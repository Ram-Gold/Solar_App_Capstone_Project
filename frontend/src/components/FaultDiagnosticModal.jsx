import { useState, useEffect, useRef } from 'react'
import {
  X,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  UploadCloud,
  CheckCircle2,
  Check,
  Trash2,
  Loader2,
  Sun,
  Zap,
  Battery,
  Radio,
  Eye,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Wrench,
  Activity,
  Layers,
} from 'lucide-react'
import {
  uploadEvidenceFile,
  submitWarrantyClaim,
  FAULT_EVIDENCE_ACCEPT,
  MAX_FAULT_EVIDENCE_FILES,
  validateFaultEvidenceFile,
} from '../lib/customerService'
import { sanitizeText } from '../lib/sanitize.js'
import useModalBehavior from '../hooks/useModalBehavior'
import AnimatedConfirmation from './ui/AnimatedConfirmation'
import WarrantyTermsModal from './WarrantyTermsModal'
import {
  DIAGNOSTIC_TREE,
  DEFAULT_CRITERIA_STATE,
  SYMPTOM_SEVERITY_PRIORITY,
  analyzeProductContext,
  evaluateDiagnosticCriteria,
  enrichDiagnosisNode,
} from '../lib/solarDiagnosticEngine'

const ISSUE_CATEGORIES = [
  { id: 'No Power / Won\'t Turn On', label: 'No Power / Won\'t Turn On', icon: Zap },
  { id: 'Battery / Rapid Discharge', label: 'Battery / Rapid Discharge', icon: Battery },
  { id: 'Dim Lighting / Low Lux', label: 'Dim Lighting / Low Output', icon: Sun },
  { id: 'Remote Control Failure', label: 'Remote Control Issue', icon: Radio },
  { id: 'Sensor / Dusk-Dawn Failure', label: 'Sensor Not Detecting', icon: Eye },
  { id: 'Physical / Water Ingress', label: 'Physical / Water Damage', icon: AlertTriangle },
]

const SYMPTOM_TO_CATEGORY_MAP = {
  SYMPTOM_NO_POWER: 'No Power / Won\'t Turn On',
  SYMPTOM_SHORT_RUNTIME: 'Battery / Rapid Discharge',
  SYMPTOM_DIM_FLICKER: 'Dim Lighting / Low Lux',
  SYMPTOM_DAYTIME_ON: 'Sensor / Dusk-Dawn Failure',
  SYMPTOM_PHYSICAL_HOTSPOT: 'Physical / Water Ingress',
  SYMPTOM_SENSOR_REMOTE: 'Remote Control Failure',
}

const SYMPTOM_META = {
  SYMPTOM_NO_POWER: {
    icon: Zap,
    label: 'Light Does NOT Turn On at Night',
    desc: 'Fixture remains completely unlit after dusk despite daytime sun exposure.',
  },
  SYMPTOM_SHORT_RUNTIME: {
    icon: Battery,
    label: 'Shuts Off Prematurely (1–3 Hours)',
    desc: 'Illuminates normally at dusk but depletes battery rapidly before morning.',
  },
  SYMPTOM_DIM_FLICKER: {
    icon: Sun,
    label: 'Dim Illumination or Flickering LEDs',
    desc: 'Sub-nominal brightness, strobing LED modules, or partial array blackout.',
  },
  SYMPTOM_DAYTIME_ON: {
    icon: Eye,
    label: 'Light Stays ON During Bright Daytime',
    desc: 'LEDs fail to power off in full sunlight, bypassing dusk-to-dawn sensor.',
  },
  SYMPTOM_PHYSICAL_HOTSPOT: {
    icon: AlertTriangle,
    label: 'Panel Heat / Discoloration / Broken Glass',
    desc: 'Burned cell discoloration, shattered tempered glass, or loose mounting hardware.',
  },
  SYMPTOM_SENSOR_REMOTE: {
    icon: Radio,
    label: 'Remote Control / Radar Not Responding',
    desc: 'Handheld infrared controller or radar microwave induction fails to trigger.',
  },
}

const STEPS = [
  { num: 1, label: 'Symptom', short: 'Symptom' },
  { num: 2, label: 'Electrical', short: 'Electric' },
  { num: 3, label: 'Enclosure', short: 'Seal' },
  { num: 4, label: 'Environment', short: 'Sun' },
  { num: 5, label: 'Solution', short: 'Solution' },
]

/**
 * Strips markdown symbols (# headings, asterisks, backticks) leaving clean text.
 */
function cleanMarkdown(str) {
  if (!str) return ''
  return String(str)
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^[*-]\s+/gm, '')
    .replace(/\*\*/g, '')
    .trim()
}

/**
 * Parses inline **bold** and `code` tokens and renders them as styled React elements
 * instead of displaying literal markdown asterisks.
 */
function renderFormattedText(text) {
  if (!text) return null
  const cleaned = String(text)
    .replace(/^#+\s*/gm, '')
    .trim()

  const parts = cleaned.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-jds-on-surface">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="px-1 py-0.5 rounded bg-jds-surface-container font-mono text-[11px] text-jds-primary font-semibold">
          {part.slice(1, -1)}
        </code>
      )
    }
    // Clean any stray asterisks
    const plain = part.replace(/\*\*/g, '')
    return <span key={index}>{plain}</span>
  })
}

function getQuestionTitle(nodeKey, node) {
  if (nodeKey === 'ROOT') {
    return 'What issue is your solar lighting unit experiencing?'
  }
  if (nodeKey.startsWith('SYMPTOM_')) {
    return 'Check Electrical Continuity & Switch State'
  }
  if (nodeKey.includes('_PHYSICAL') || nodeKey.includes('_ELECTRICAL')) {
    return 'Inspect Physical Enclosure & Cable Connection'
  }
  if (nodeKey.includes('_ENV') || nodeKey.includes('_CONTROL')) {
    return 'Verify Sunlight Exposure & Environmental Factors'
  }
  return cleanMarkdown(node?.title) || 'Solar Hardware Assessment'
}

function getQuestionPrompt(nodeKey, node, product) {
  if (nodeKey === 'ROOT') {
    return `Select one or more symptoms observed on your ${product?.product_name || 'equipment'}:`
  }
  if (nodeKey.startsWith('SYMPTOM_')) {
    return 'During peak daylight hours (11:00 AM – 2:00 PM), observe the small charging indicator LED bead and verify whether the master push-button switch is toggled.'
  }
  if (nodeKey.includes('_PHYSICAL') || nodeKey.includes('_ELECTRICAL')) {
    return 'Examine the optical polycarbonate lens, tempered solar glass, and waterproof rotary cable collar for loose connections or seal compromises.'
  }
  if (nodeKey.includes('_ENV') || nodeKey.includes('_CONTROL')) {
    return 'Assess recent weather patterns, tree shading, or roof overhang obstructions affecting daily battery harvesting over the past 72 hours.'
  }
  if (typeof node?.message === 'function') {
    return cleanMarkdown(node.message(product))
  }
  return cleanMarkdown(node?.message)
}

function getDiagnosisSummary(node, product) {
  if (!node) return ''
  const raw = typeof node.message === 'function' ? node.message(product) : (node.message || '')
  const lines = raw.split('\n').filter((l) => !l.trim().startsWith('#'))
  const paragraphs = lines.join('\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const narrative = paragraphs.filter(
    (p) => !p.startsWith('*') && !p.startsWith('1.') && !p.toLowerCase().includes('probable root') && !p.toLowerCase().includes('remedy')
  )
  return narrative.join(' ') || paragraphs[0] || ''
}

function getDiagnosisRootCauses(node, product) {
  if (!node) return []
  const raw = typeof node.message === 'function' ? node.message(product) : (node.message || '')
  const causes = []
  const lines = raw.split('\n')
  let inCausesSection = false

  for (const line of lines) {
    const trimmed = line.trim()
    const lower = trimmed.toLowerCase()

    if (
      lower.includes('probable root cause') ||
      lower.includes('why this criterion triggered') ||
      lower.includes('immediate safety protocol') ||
      lower.includes('why did this happen')
    ) {
      inCausesSection = true
      continue
    }

    if (inCausesSection && trimmed.startsWith('#')) {
      break
    }

    if (inCausesSection && (trimmed.startsWith('*') || /^\d+\./.test(trimmed))) {
      const cleanLine = trimmed.replace(/^[*0-9.]+\s*/, '').trim()
      if (cleanLine) causes.push(cleanLine)
    }
  }

  return causes
}

export default function FaultDiagnosticModal({
  isOpen,
  onClose,
  purchase,
  customerToken,
  existingClaim = null,
  onClaimSubmitted,
  onTrackClaims,
  initialMode = 'assistant', // 'assistant' | 'claim'
}) {
  const isClaimBlocked = Boolean(existingClaim)
  const [activeTab, setActiveTab] = useState(
    initialMode === 'claim' && !isClaimBlocked ? 'claim' : 'wizard'
  )

  // === WIZARD STATE (Simple question & multiple choices flow) ===
  const [history, setHistory] = useState(['ROOT'])
  const [criteriaState, setCriteriaState] = useState(DEFAULT_CRITERIA_STATE)
  const [currentDiagnosis, setCurrentDiagnosis] = useState(null)
  const [selectedRootSymptoms, setSelectedRootSymptoms] = useState([])

  // === SAFETY ACKNOWLEDGMENT & MODAL STATE ===
  const [isPreTroubleshootUnlocked, setIsPreTroubleshootUnlocked] = useState(false)
  const [isActionStepsUnlocked, setIsActionStepsUnlocked] = useState(false)
  const [isSafetyModalOpen, setIsSafetyModalOpen] = useState(false)
  const [isWarrantyPolicyOpen, setIsWarrantyPolicyOpen] = useState(false)

  // === CLAIM FORM STATE (Multi-Category selection support) ===
  const [selectedCategories, setSelectedCategories] = useState([ISSUE_CATEGORIES[0].id])
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [isUploading, setIsUploading] = useState(false)
  const [claimError, setClaimError] = useState('')
  const [descriptionError, setDescriptionError] = useState('')
  const [mediaError, setMediaError] = useState('')
  const [isSuccess, setIsSuccess] = useState(false)
  const [submittedClaimId, setSubmittedClaimId] = useState(null)
  const [isConfirmedTransition, setIsConfirmedTransition] = useState(false)
  const previewUrlsRef = useRef(new Set())

  const revokePreviewUrl = (url) => {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url)
      previewUrlsRef.current.delete(url)
    }
  }

  const revokeAllPreviewUrls = () => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    }
    previewUrlsRef.current.clear()
  }

  useEffect(() => {
    return () => {
      revokeAllPreviewUrls()
    }
  }, [])

  const handleClose = () => {
    if (isWarrantyPolicyOpen) {
      setIsWarrantyPolicyOpen(false)
      return
    }
    if (isSafetyModalOpen) {
      setIsSafetyModalOpen(false)
      return
    }
    setActiveTab(initialMode === 'claim' && !isClaimBlocked ? 'claim' : 'wizard')
    setSelectedCategories([ISSUE_CATEGORIES[0].id])
    setIsSuccess(false)
    setSubmittedClaimId(null)
    setIsConfirmedTransition(false)
    setDescription('')
    revokeAllPreviewUrls()
    setFiles([])
    setClaimError('')
    setDescriptionError('')
    setMediaError('')
    handleReset()
    onClose()
  }

  const { backdropProps } = useModalBehavior({
    isOpen: Boolean(isOpen && purchase),
    onClose: handleClose,
  })

  if (!isOpen || !purchase) return null

  const productContext = analyzeProductContext(purchase)
  const currentNodeKey = history[history.length - 1]
  const isSolutionView = currentNodeKey === 'SOLUTION' && currentDiagnosis !== null
  const currentNode = DIAGNOSTIC_TREE[currentNodeKey] || DIAGNOSTIC_TREE.ROOT

  // Determine current step index (1 to 5)
  let currentStepNum = 1
  if (isSolutionView) {
    currentStepNum = 5
  } else if (currentNodeKey === 'ROOT') {
    currentStepNum = 1
  } else if (currentNodeKey.startsWith('SYMPTOM_')) {
    currentStepNum = 2
  } else if (currentNodeKey.includes('_PHYSICAL') || currentNodeKey.includes('_ELECTRICAL')) {
    currentStepNum = 3
  } else if (currentNodeKey.includes('_ENV') || currentNodeKey.includes('_CONTROL')) {
    currentStepNum = 4
  } else {
    currentStepNum = Math.min(5, Math.max(1, history.length))
  }

  // Toggle selection for multiple symptoms on Step 1 (ROOT)
  const toggleRootSymptom = (opt) => {
    setSelectedRootSymptoms((prev) => {
      const exists = prev.some((s) => s.next === opt.next)
      if (exists) {
        return prev.filter((s) => s.next !== opt.next)
      }
      return [...prev, opt]
    })
  }

  // Toggle selection for hardware issue categories in Claim Form
  const toggleCategory = (catId) => {
    setSelectedCategories((prev) => {
      const exists = prev.includes(catId)
      if (exists) {
        if (prev.length <= 1) return prev // Maintain at least 1 category selected
        return prev.filter((id) => id !== catId)
      }
      return [...prev, catId]
    })
  }

  // Advance from Step 1 (ROOT) after selecting one or more symptoms
  const handleContinueRootSymptoms = () => {
    if (selectedRootSymptoms.length === 0) return

    // 1. Sort selected symptoms by safety & severity priority (Physical > Blackout > Short Run > Dim > Daytime > Sensor)
    const sortedSymptoms = [...selectedRootSymptoms].sort((a, b) => {
      const symA = a.criteriaPatch?.symptom || a.next.replace('SYMPTOM_', '')
      const symB = b.criteriaPatch?.symptom || b.next.replace('SYMPTOM_', '')
      const pA = SYMPTOM_SEVERITY_PRIORITY[symA] || 99
      const pB = SYMPTOM_SEVERITY_PRIORITY[symB] || 99
      return pA - pB
    })

    const primarySymptom = sortedSymptoms[0]
    const allSymptomKeys = sortedSymptoms
      .map((s) => s.criteriaPatch?.symptom || s.next.replace('SYMPTOM_', ''))
      .filter(Boolean)

    // 2. Merge all selected symptoms' criteria patches
    let mergedCriteria = {
      ...criteriaState,
      symptoms: allSymptomKeys,
      symptom: primarySymptom.criteriaPatch?.symptom || criteriaState.symptom,
    }

    sortedSymptoms.forEach((s) => {
      if (s.criteriaPatch) {
        mergedCriteria = { ...mergedCriteria, ...s.criteriaPatch }
      }
    })

    // Primary symptom (highest safety severity) takes precedence
    if (primarySymptom?.criteriaPatch) {
      mergedCriteria = {
        ...mergedCriteria,
        ...primarySymptom.criteriaPatch,
        symptoms: allSymptomKeys,
      }
    }
    setCriteriaState(mergedCriteria)

    // 3. Advance to the primary symptom's next branch
    const nextKey = primarySymptom.next
    const nextNode = DIAGNOSTIC_TREE[nextKey]

    if (nextKey === 'EVALUATE_CRITERIA') {
      const verdict = evaluateDiagnosticCriteria(mergedCriteria, purchase)
      setCurrentDiagnosis(verdict)
      setHistory((prev) => [...prev, 'SOLUTION'])
      return
    }

    if (nextNode && nextNode.faultCode) {
      const enriched = enrichDiagnosisNode(nextKey, nextNode, purchase, mergedCriteria)
      setCurrentDiagnosis(enriched)
      setHistory((prev) => [...prev, 'SOLUTION'])
      return
    }

    if (nextNode) {
      setHistory((prev) => [...prev, nextKey])
    }
  }

  // Handle selecting a multiple-choice option
  const handleSelectOption = (opt) => {
    if (opt.action === 'CLOSE') {
      handleClose()
      return
    }

    if (opt.next === 'TRANSFER_TO_CLAIM') {
      transferToClaim(opt.category)
      return
    }

    if (opt.next === 'ROOT') {
      handleReset()
      return
    }

    // Merge criteria patch if present
    const nextCriteria = opt.criteriaPatch ? { ...criteriaState, ...opt.criteriaPatch } : { ...criteriaState }
    if (opt.criteriaPatch) {
      setCriteriaState(nextCriteria)
    }

    // Trigger criteria rule evaluation
    if (opt.next === 'EVALUATE_CRITERIA') {
      const verdict = evaluateDiagnosticCriteria(nextCriteria, purchase)
      setCurrentDiagnosis(verdict)
      setHistory((prev) => [...prev, 'SOLUTION'])
      return
    }

    const nextNode = DIAGNOSTIC_TREE[opt.next]

    // If next node is a leaf verdict node (has fault code)
    if (nextNode && nextNode.faultCode) {
      const enriched = enrichDiagnosisNode(opt.next, nextNode, purchase, nextCriteria)
      setCurrentDiagnosis(enriched)
      setHistory((prev) => [...prev, 'SOLUTION'])
      return
    }

    // Advance to next question
    if (nextNode) {
      setHistory((prev) => [...prev, opt.next])
    }
  }

  // Step back to previous question
  const handleBack = () => {
    if (history.length <= 1) return
    if (isSolutionView) {
      setCurrentDiagnosis(null)
      setIsActionStepsUnlocked(false)
    }
    setHistory((prev) => prev.slice(0, -1))
  }

  // Reset wizard back to question 1
  const handleReset = () => {
    setHistory(['ROOT'])
    setCriteriaState(DEFAULT_CRITERIA_STATE)
    setCurrentDiagnosis(null)
    setSelectedRootSymptoms([])
    setSelectedCategories([ISSUE_CATEGORIES[0].id])
    setIsPreTroubleshootUnlocked(false)
    setIsActionStepsUnlocked(false)
    setIsSafetyModalOpen(false)
    setIsWarrantyPolicyOpen(false)
  }

  // Transfer diagnostic summary into the warranty claim form
  const transferToClaim = (suggestedCategory) => {
    if (isClaimBlocked) return
    if (suggestedCategory) {
      setSelectedCategories([suggestedCategory])
    } else if (selectedRootSymptoms.length > 0) {
      const mapped = selectedRootSymptoms
        .map((s) => SYMPTOM_TO_CATEGORY_MAP[s.next])
        .filter(Boolean)
      if (mapped.length > 0) {
        setSelectedCategories(Array.from(new Set(mapped)))
      } else if (currentDiagnosis?.category) {
        setSelectedCategories([currentDiagnosis.category])
      }
    } else if (currentDiagnosis?.category) {
      setSelectedCategories([currentDiagnosis.category])
    }

    let prefill
    const selectedSymptomsText =
      selectedRootSymptoms.length > 0
        ? `Selected Symptoms: ${selectedRootSymptoms.map((s) => cleanMarkdown(s.label)).join(', ')}\n`
        : ''

    if (currentDiagnosis) {
      const scorecardLines = (currentDiagnosis.criteriaScorecard || [])
        .map((c) => `- ${cleanMarkdown(c.criterion)} (${c.weightLabel}): [${c.status}] ${cleanMarkdown(c.observation)}`)
        .join('\n')

      const symptomsBreakdown =
        selectedRootSymptoms.length > 1
          ? `Reported Symptoms (${selectedRootSymptoms.length}):\n` +
          selectedRootSymptoms.map((s, idx) => `  ${idx + 1}. ${cleanMarkdown(s.label)}`).join('\n') +
          '\n\n'
          : ''

      const compoundLines =
        symptomsBreakdown +
        (currentDiagnosis.compoundFactors && currentDiagnosis.compoundFactors.length > 0
          ? `Compound / Contributing Factors:\n` +
          currentDiagnosis.compoundFactors.map((f) => `- ${f.code} (${f.title}): ${cleanMarkdown(f.detail)}`).join('\n') +
          '\n'
          : '')

      const warrantyLine = currentDiagnosis.warrantyEvaluation
        ? `${cleanMarkdown(currentDiagnosis.warrantyEvaluation.verdictLabel)} — ${cleanMarkdown(currentDiagnosis.warrantyEvaluation.policyReason)}`
        : 'Pending Technician Inspection'

      prefill = `[MULTI-CRITERIA DIAGNOSTIC TRIAGE REPORT]
Fault Code: ${currentDiagnosis.faultCode || 'N/A'} (${currentDiagnosis.ruleId || 'RULE-MATCH'})
Diagnosis: ${cleanMarkdown(currentDiagnosis.title) || 'Reported Hardware Fault'}
Severity: ${currentDiagnosis.severityLabel || 'Standard Inspection'}
Rule Confidence: ${currentDiagnosis.confidence || 'Multi-Criteria Verified'}
Equipment Form Factor: ${productContext.formFactorLabel}
${selectedSymptomsText}
Evaluated 4-Pillar Scorecard:
${scorecardLines || '- Standard physical triage completed'}
${compoundLines}
Telemetry State:
- PV Circuit: ${currentDiagnosis.telemetry?.pvEfficiency || 'Nominal'} (${currentDiagnosis.telemetry?.panelVoltage || 'Nominal'})
- Battery State: ${currentDiagnosis.telemetry?.batteryVoltage || 'Nominal'}
- Controller / BMS: ${currentDiagnosis.telemetry?.bmsState || 'Nominal'}
- Enclosure IP Seal: ${currentDiagnosis.telemetry?.ipIntegrity || 'Nominal'}

Warranty Criteria Assessment:
${warrantyLine}`
    } else {
      prefill = `[MULTI-CRITERIA CLAIM REPORT]
Product: ${purchase.product_name} (${productContext.formFactorLabel})
Serial #: ${purchase.serial_number || 'N/A'}
${selectedSymptomsText}Customer requested technician bench evaluation.`
    }

    setDescription(prefill)
    setActiveTab('claim')
  }

  const formatFileSize = (bytes) => {
    if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) return ''
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // File upload handlers for claim form (photos-only Fault Evidence)
  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
    if (selected.length === 0) return

    setClaimError('')
    setMediaError('')

    for (const file of selected) {
      const fileError = validateFaultEvidenceFile(file)
      if (fileError) {
        setMediaError(fileError)
        return
      }
    }

    if (files.length + selected.length > MAX_FAULT_EVIDENCE_FILES) {
      setMediaError(`Maximum ${MAX_FAULT_EVIDENCE_FILES} Fault Evidence photos allowed.`)
      return
    }

    const nextEntries = selected.map((file) => {
      const previewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : ''
      if (previewUrl) previewUrlsRef.current.add(previewUrl)
      return { file, previewUrl }
    })

    setFiles((prev) => [...prev, ...nextEntries])
  }

  const handleRemoveFile = (index) => {
    setClaimError('')
    setMediaError('')
    setFiles((prev) => {
      const target = prev[index]
      if (target?.previewUrl) revokePreviewUrl(target.previewUrl)
      return prev.filter((_, i) => i !== index)
    })
  }

  const handleSubmitClaim = async (e) => {
    e.preventDefault()
    setClaimError('')
    setDescriptionError('')
    setMediaError('')

    if (isClaimBlocked) {
      setClaimError('A warranty claim has already been filed for this purchased product.')
      return
    }

    let hasValidationError = false
    if (!description.trim()) {
      setDescriptionError('Please provide a brief description of the fault.')
      hasValidationError = true
    }
    if (files.length === 0) {
      setMediaError('Please attach at least one Fault Evidence photo before submitting.')
      hasValidationError = true
    }
    if (hasValidationError) return

    try {
      setIsUploading(true)
      const uploadedUrls = []
      for (const entry of files) {
        const url = await uploadEvidenceFile(entry.file)
        uploadedUrls.push(url)
      }

      const categoryPayload =
        selectedCategories.length > 0
          ? selectedCategories.join(', ')
          : ISSUE_CATEGORIES[0].id

      const res = await submitWarrantyClaim({
        token: customerToken,
        purchaseId: purchase.id,
        issueCategory: categoryPayload,
        description: sanitizeText(description, { maxLength: 2000, allowMultiline: true }),
        mediaUrls: uploadedUrls,
      })

      setIsSuccess(true)
      setSubmittedClaimId(res.claimId)
      setIsConfirmedTransition(true)
      if (onClaimSubmitted) onClaimSubmitted()
    } catch (err) {
      console.error('Submission failed:', err)
      setClaimError(err.message || 'Failed to submit warranty diagnostic claim.')
    } finally {
      setIsUploading(false)
    }
  }

  // Filter out meta navigation options (like 'Back' or 'Restart' which we handle in the wizard bar)
  const currentOptions = (currentNode.options || []).filter(
    (opt) => opt.next !== 'ROOT' && opt.action !== 'CLOSE'
  )

  const rootCauses = isSolutionView ? getDiagnosisRootCauses(currentDiagnosis, purchase) : []

  return (
    <div
      {...backdropProps}
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-5 bg-black/60 backdrop-blur-sm overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-jds-surface border border-jds-outline-variant/40 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden my-2 sm:my-6 flex flex-col max-h-[94vh] animate-in fade-in zoom-in-95 duration-200"
      >

        {/* Header */}
        <div className="p-3 sm:p-4 border-b border-jds-outline-variant/30 flex items-center justify-between bg-jds-surface-container-low shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-jds-primary/10 flex items-center justify-center text-jds-primary shadow-2xs shrink-0">
              <Wrench className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-jds-on-surface truncate">
                  Solar Troubleshooting Guide
                </h2>
              </div>
              <p className="text-xs text-jds-on-surface-variant truncate">
                Unit: <strong className="text-jds-on-surface font-semibold">{purchase.product_name}</strong> • {productContext.formFactorLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {activeTab === 'wizard' && (
              <button
                type="button"
                onClick={handleReset}
                title="Restart Troubleshooter"
                aria-label="Restart Troubleshooter"
                className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-jds-on-surface-variant hover:text-jds-primary rounded-xl hover:bg-jds-surface-container transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-jds-on-surface-variant hover:text-jds-on-surface rounded-xl hover:bg-jds-surface-container transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Switcher (locked/hidden during confirmation splash & post-submission summary) */}
        {!isSuccess && !isConfirmedTransition && (
          <div className="flex items-center justify-between border-b border-jds-outline-variant/30 bg-jds-surface-container/30 px-4 py-2 shrink-0 gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('wizard')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${activeTab === 'wizard'
                  ? 'bg-jds-primary text-jds-on-primary shadow-sm'
                  : 'text-jds-on-surface-variant hover:text-jds-on-surface hover:bg-jds-surface-container'
                  }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Troubleshooting Wizard</span>
              </button>

              <button
                type="button"
                disabled={isClaimBlocked}
                onClick={() => {
                  if (isClaimBlocked) return
                  if (!description && (selectedRootSymptoms.length > 0 || currentDiagnosis)) {
                    transferToClaim()
                  } else {
                    setActiveTab('claim')
                  }
                }}
                title={isClaimBlocked ? 'A warranty claim has already been filed for this unit' : undefined}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${isClaimBlocked
                    ? 'opacity-50 cursor-not-allowed text-jds-on-surface-variant'
                    : activeTab === 'claim'
                      ? 'bg-jds-primary text-jds-on-primary shadow-sm'
                      : 'text-jds-on-surface-variant hover:text-jds-on-surface hover:bg-jds-surface-container'
                  }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isClaimBlocked ? 'Claim On File' : 'File Warranty Claim'}</span>
              </button>
            </div>

            <div className="text-[11px] text-jds-on-surface-variant hidden sm:block">
              {purchase.is_warranty_active ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Warranty Active</span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">Post-Warranty Servicing</span>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 1: PRODUCT MATCHER-STYLE MULTIPLE CHOICE WIZARD */}
        {/* ========================================================= */}
        {activeTab === 'wizard' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-jds-surface flex flex-col justify-between">

            <div className="space-y-6">
              {/* Stepper (Minimal Linear Progress Bar like Product Matcher) */}
              <div className="max-w-md mx-auto px-2 select-none" aria-label={`Step ${currentStepNum} of ${STEPS.length}`}>
                <div className="relative">
                  {/* Base Track Line */}
                  <div className="absolute top-2.5 left-[10%] right-[10%] h-[2px] -translate-y-1/2 bg-neutral-200 dark:bg-neutral-800 z-0">
                    <div
                      className="h-full bg-jds-primary transition-all duration-300 ease-out"
                      style={{
                        width: `${((currentStepNum - 1) / (STEPS.length - 1)) * 100}%`,
                      }}
                    />
                  </div>

                  {/* Step Markers */}
                  <div className="grid grid-cols-5 relative z-10">
                    {STEPS.map((s) => {
                      const isCompleted = currentStepNum > s.num
                      const isCurrent = currentStepNum === s.num

                      return (
                        <div key={s.num} className="flex flex-col items-center">
                          <div className="h-5 flex items-center justify-center">
                            {isCurrent ? (
                              <div className="size-[18px] rounded-full border-2 border-jds-primary bg-jds-surface flex items-center justify-center shadow-xs">
                                <div className="size-2 rounded-full bg-jds-primary" />
                              </div>
                            ) : isCompleted ? (
                              <div className="size-2.5 rounded-full bg-jds-primary" />
                            ) : (
                              <div className="size-2.5 rounded-full bg-neutral-400 dark:bg-neutral-600" />
                            )}
                          </div>
                          <span
                            className={`mt-1.5 text-[11px] text-center transition-colors truncate max-w-full px-0.5 ${isCurrent
                              ? 'text-jds-on-surface font-semibold'
                              : 'text-jds-on-surface-variant/70'
                              }`}
                          >
                            <span className="hidden sm:inline">{s.label}</span>
                            <span className="sm:hidden">{s.short}</span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* ========================================================= */}
              {/* FINAL SOLUTION VIEW */}
              {/* ========================================================= */}
              {isSolutionView ? (
                <div className="space-y-5 animate-in fade-in duration-200">
                  {/* Top Verdict Card */}
                  <div className="p-5 rounded-2xl bg-jds-surface-container-low border border-jds-outline-variant/40 space-y-3.5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full border ${currentDiagnosis.severity === 'critical'
                          ? 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                          : currentDiagnosis.severity === 'moderate'
                            ? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                            : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                          }`}
                      >
                        {currentDiagnosis.severityLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg sm:text-xl font-bold text-jds-on-surface">
                        {renderFormattedText(currentDiagnosis.title)}
                      </h3>
                      <p className="text-xs sm:text-sm text-jds-on-surface-variant mt-1.5 leading-relaxed">
                        {renderFormattedText(getDiagnosisSummary(currentDiagnosis, purchase))}
                      </p>
                      {selectedRootSymptoms.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2.5">
                          <span className="text-[11px] font-semibold text-jds-on-surface-variant">Reported Symptoms:</span>
                          {selectedRootSymptoms.map((s) => (
                            <span
                              key={s.next}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-jds-surface-container-high text-jds-on-surface border border-jds-outline-variant/40"
                            >
                              {s.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Probable Root Causes */}
                    {rootCauses.length > 0 && (
                      <div className="pt-3 border-t border-jds-outline-variant/25 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-jds-on-surface-variant">
                          Probable Contributing Factors
                        </div>
                        <ul className="space-y-1.5 text-xs text-jds-on-surface-variant">
                          {rootCauses.map((cause, cIdx) => (
                            <li key={cIdx} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-jds-primary shrink-0 mt-1.5" />
                              <span className="leading-relaxed">{renderFormattedText(cause)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Step-by-Step DIY Remedy Card */}
                  {currentDiagnosis.remedySteps && currentDiagnosis.remedySteps.length > 0 && (
                    <div className="rounded-2xl bg-jds-surface border border-jds-outline-variant/40 overflow-hidden relative">
                      {/* Section Header */}
                      <div className="p-5 pb-3 flex items-center justify-between gap-2 border-b border-jds-outline-variant/20">
                        <div className="flex items-center gap-2 text-xs font-bold text-jds-on-surface uppercase tracking-wider">
                          <Wrench className="w-4 h-4 text-jds-primary" />
                          <span>Recommended Solution & Action Steps</span>
                        </div>
                      </div>

                      {/* Steps Container: blurred when locked */}
                      <div className="p-5 relative">
                        <div
                          className={`space-y-4 ${!isActionStepsUnlocked
                            ? 'filter blur-sm select-none pointer-events-none opacity-30'
                            : ''
                            }`}
                        >
                          {/* Safety Warning BEFORE Doing Actions */}
                          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <div className="text-xs space-y-0.5">
                              <span className="font-bold text-rose-600 dark:text-rose-400 block uppercase tracking-wider text-[10px]">
                                Safety Warning Before Doing Actions
                              </span>
                              <p className="text-jds-on-surface-variant leading-relaxed">
                                Turn off main power switches and disconnect solar panel leads before touching terminals. Work on a stable surface, use insulated tools, and avoid shorting battery poles.
                              </p>
                            </div>
                          </div>

                          {/* Action Steps List */}
                          <div className="space-y-2">
                            {currentDiagnosis.remedySteps.map((step, idx) => (
                              <div
                                key={idx}
                                className="p-3 rounded-xl bg-jds-surface-container/40 border border-jds-outline-variant/30 flex items-start gap-3"
                              >
                                <span className="w-6 h-6 rounded-full bg-jds-primary/10 text-jds-primary font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                                <span className="text-xs sm:text-sm text-jds-on-surface leading-relaxed font-medium">
                                  {renderFormattedText(step)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Safety Warning AFTER Doing Actions (Under everything) */}
                          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-3">
                            <div className="flex items-start gap-2.5">
                              <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                              <div className="text-xs space-y-1">
                                <span className="font-bold text-rose-500 block uppercase tracking-wider text-[10px]">
                                  Safety Warning After Doing Actions
                                </span>
                                <p className="text-jds-on-surface-variant leading-relaxed">
                                  If the problem does not resolve, stop troubleshooting immediately. Do not force internal disassembly, as this risks breaking the system further. Contact the store or file a warranty claim for technician evaluation.
                                </p>
                              </div>
                            </div>
                            {isClaimBlocked ? (
                              <button
                                type="button"
                                onClick={() => {
                                  handleClose()
                                  onTrackClaims?.()
                                }}
                                className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-jds-surface-container border border-jds-outline-variant/60 hover:bg-jds-surface-container-high text-jds-on-surface text-xs font-semibold shrink-0 cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                              >
                                <ShieldCheck className="w-4 h-4 text-jds-primary" />
                                <span>View Existing Claim</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => transferToClaim()}
                                className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                              >
                                <ShieldCheck className="w-4 h-4" />
                                <span>File Warranty Claim</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Blur Precaution Overlay & Unlock Modal Trigger */}
                        {!isActionStepsUnlocked && (
                          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-jds-surface/85 backdrop-blur-xs">
                            <div className="max-w-md space-y-3 p-5 rounded-2xl bg-jds-surface border border-rose-500/40 shadow-xl">
                              <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                                <AlertTriangle className="w-5 h-5" />
                              </div>
                              <div className="space-y-1">
                                <h4 className="text-sm font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                                  Warning
                                </h4>
                                <p className="text-xs text-jds-on-surface-variant leading-relaxed">
                                  These troubleshooting steps involve hands-on equipment handling. They are blurred to prevent personal harm and system damage. Review our safety warning before proceeding.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsSafetyModalOpen(true)}
                                className="w-full px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                              >
                                <ShieldAlert className="w-4 h-4" />
                                <span>Review Safety Warning</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-jds-outline-variant/60 hover:bg-jds-surface-container text-xs font-semibold text-jds-on-surface flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Troubleshoot Another Issue</span>
                    </button>

                    <div className="w-full sm:w-auto flex items-center gap-2">
                      {isClaimBlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            handleClose()
                            onTrackClaims?.()
                          }}
                          className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-jds-surface-container border border-jds-outline-variant/60 text-jds-on-surface text-xs font-semibold hover:bg-jds-surface-container-high flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-jds-primary" />
                          <span>View Existing Claim</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => transferToClaim()}
                          className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-jds-primary text-jds-on-primary text-xs font-semibold hover:bg-jds-primary/90 flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>File Warranty Claim</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleClose}
                        className="px-4 py-2.5 rounded-xl bg-jds-surface-container hover:bg-jds-surface-container-high text-xs font-semibold text-jds-on-surface transition-all cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* ========================================================= */
                /* QUESTION & MULTIPLE CHOICES VIEW */
                /* ========================================================= */
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Question Header */}
                  <div className="text-center max-w-xl mx-auto space-y-2">
                    <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-jds-primary/10 text-jds-primary text-[11px] font-semibold tracking-wide uppercase">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Diagnostic Stage {currentStepNum} of 4</span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold tracking-tight text-jds-on-surface">
                      {renderFormattedText(getQuestionTitle(currentNodeKey, currentNode))}
                    </h3>
                    <p className="text-xs sm:text-sm text-jds-on-surface-variant leading-relaxed">
                      {renderFormattedText(getQuestionPrompt(currentNodeKey, currentNode, purchase))}
                    </p>
                  </div>

                  {/* Multiple Choices */}
                  {currentNodeKey === 'ROOT' ? (
                    /* Step 1: Multi-Choice Primary Symptom Cards with Checkboxes & Continue Toolbar */
                    <div className="relative rounded-2xl overflow-hidden">
                      <div
                        className={`space-y-4 ${!isPreTroubleshootUnlocked
                          ? 'filter blur-sm select-none pointer-events-none opacity-30'
                          : ''
                          }`}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {currentOptions.map((opt) => {
                            const meta = SYMPTOM_META[opt.next] || {
                              icon: AlertTriangle,
                              label: opt.label,
                              desc: 'Reported hardware symptom',
                            }
                            const Icon = meta.icon
                            const isSelected = selectedRootSymptoms.some((s) => s.next === opt.next)

                            return (
                              <button
                                key={opt.next}
                                type="button"
                                onClick={() => toggleRootSymptom(opt)}
                                aria-pressed={isSelected}
                                className={`p-4 rounded-2xl border transition-all text-left group flex items-start gap-3.5 shadow-2xs hover:shadow-sm active:scale-[0.99] cursor-pointer ${isSelected
                                  ? 'border-jds-primary bg-jds-primary/5 ring-1 ring-jds-primary/30'
                                  : 'border-jds-outline-variant/50 bg-jds-surface hover:border-jds-primary/60 hover:bg-jds-primary/[0.02]'
                                  }`}
                              >
                                <div
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${isSelected
                                    ? 'bg-jds-primary text-jds-on-primary'
                                    : 'bg-jds-surface-container group-hover:bg-jds-primary/10 group-hover:text-jds-primary text-jds-on-surface-variant'
                                    }`}
                                >
                                  <Icon className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-xs sm:text-sm font-bold transition-colors leading-snug ${isSelected ? 'text-jds-primary' : 'text-jds-on-surface group-hover:text-jds-primary'
                                      }`}
                                  >
                                    {renderFormattedText(meta.label)}
                                  </div>
                                  <p className="text-[11px] text-jds-on-surface-variant mt-1 leading-relaxed line-clamp-2">
                                    {renderFormattedText(meta.desc)}
                                  </p>
                                </div>
                                <div
                                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-all ${isSelected
                                    ? 'bg-jds-primary border-jds-primary text-jds-on-primary shadow-2xs'
                                    : 'border-jds-outline-variant/80 group-hover:border-jds-primary/60 bg-jds-surface'
                                    }`}
                                >
                                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                </div>
                              </button>
                            )
                          })}
                        </div>

                        {/* Multi-Selection Action Toolbar */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-jds-surface-container-low/60 border border-jds-outline-variant/40">
                          <div className="text-xs text-jds-on-surface-variant flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-jds-primary shrink-0" />
                            {selectedRootSymptoms.length === 0 ? (
                              <span>Select one or more symptoms above to proceed</span>
                            ) : (
                              <span className="font-semibold text-jds-on-surface">
                                {selectedRootSymptoms.length} symptom{selectedRootSymptoms.length > 1 ? 's' : ''} selected
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={selectedRootSymptoms.length === 0}
                            onClick={handleContinueRootSymptoms}
                            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-jds-primary text-jds-on-primary font-bold text-xs sm:text-sm hover:bg-jds-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>
                              {selectedRootSymptoms.length <= 1
                                ? 'Continue Diagnostic'
                                : `Continue with ${selectedRootSymptoms.length} Symptoms`}
                            </span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Blur Precaution Overlay before troubleshooting starts */}
                      {!isPreTroubleshootUnlocked && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-jds-surface/85 backdrop-blur-xs">
                          <div className="max-w-md space-y-3 p-5 rounded-2xl bg-jds-surface border border-rose-500/40 shadow-xl">
                            <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                              <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div className="space-y-1">
                              <h4 className="text-sm font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                                Warning
                              </h4>
                              <p className="text-xs text-jds-on-surface-variant leading-relaxed">
                                Solar troubleshooting involves electrical circuits, lithium battery cells, and live DC connections. Review our safety precautions before handling equipment.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsSafetyModalOpen(true)}
                              className="w-full px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <ShieldAlert className="w-4 h-4" />
                              <span>Review Safety Warning</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Subsequent Steps: Clean Multiple Choice Tiles */
                    <div className="grid grid-cols-1 gap-2.5">
                      {currentOptions.map((opt, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectOption(opt)}
                          className="w-full p-4 rounded-xl border border-jds-outline-variant/40 bg-jds-surface hover:border-jds-primary hover:bg-jds-primary/5 transition-all text-left group flex items-center justify-between gap-3.5 shadow-2xs hover:shadow-xs active:scale-[0.99] cursor-pointer"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-jds-surface-container group-hover:bg-jds-primary/10 group-hover:text-jds-primary text-jds-on-surface-variant font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                              {String.fromCharCode(65 + idx)}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold text-jds-on-surface group-hover:text-jds-primary transition-colors leading-relaxed">
                                {renderFormattedText(opt.label)}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-jds-on-surface-variant group-hover:text-jds-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Wizard Bottom Controls */}
                  <div className="pt-4 border-t border-jds-outline-variant/30 flex items-center justify-between">
                    {history.length > 1 ? (
                      <button
                        type="button"
                        onClick={handleBack}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-jds-on-surface hover:bg-jds-surface-container transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous Question</span>
                      </button>
                    ) : (
                      <div className="text-[11px] text-jds-on-surface-variant flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-jds-primary" />
                        <span>Step 1: Multi-Symptom Hardware Intake</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1 text-xs text-jds-on-surface-variant hover:text-jds-on-surface transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Start Over</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: OFFICIAL WARRANTY CLAIM SUBMISSION */}
        {/* ========================================================= */}
        {activeTab === 'claim' && (
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-jds-surface">

            {/* Success State */}
            {isSuccess ? (
              isConfirmedTransition ? (
                <AnimatedConfirmation
                  title="Warranty Diagnostic Claim Filed"
                  description="Your diagnostic dossier and fault report have been registered with our Quiapo and Cavite service hubs."
                  referenceCode={submittedClaimId ? `TICKET #CLAIM-${submittedClaimId.slice(0, 8).toUpperCase()}` : undefined}
                  duration={1800}
                  onComplete={() => setIsConfirmedTransition(false)}
                />
              ) : (
                <div className="py-8 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-jds-on-surface">
                    Warranty Claim Submitted Successfully
                  </h3>
                  <p className="text-xs text-jds-on-surface-variant max-w-sm mx-auto leading-relaxed">
                    Your diagnostic report has been filed with our service center. Our technicians at Quiapo and Cavite will evaluate your unit under our 24-month warranty guidelines.
                  </p>
                  {submittedClaimId && (
                    <div className="p-3 rounded-xl bg-jds-surface-container/60 border border-jds-outline-variant/30 font-mono text-xs text-jds-primary font-bold">
                      TICKET #CLAIM-{submittedClaimId.slice(0, 8).toUpperCase()}
                    </div>
                  )}
                  <div className="pt-2 flex flex-col sm:flex-row items-center gap-2.5">
                    {onTrackClaims && (
                      <button
                        type="button"
                        onClick={() => {
                          handleClose()
                          onTrackClaims()
                        }}
                        className="w-full py-2.5 rounded-xl bg-jds-primary text-jds-on-primary font-semibold text-xs hover:bg-jds-primary/90 transition-all shadow-sm cursor-pointer"
                      >
                        Track Claim Status
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleClose}
                      className={`w-full py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer ${onTrackClaims
                        ? 'bg-jds-surface-container border border-jds-outline-variant/50 text-jds-on-surface hover:bg-jds-surface-container-high'
                        : 'bg-jds-primary text-jds-on-primary hover:bg-jds-primary/90 shadow-sm'
                        }`}
                    >
                      Return to Customer Portal
                    </button>
                  </div>
                </div>
              )
            ) : (
              <form onSubmit={handleSubmitClaim} noValidate className="space-y-4">

                {/* Handoff Banner from Diagnostic Wizard */}
                {currentDiagnosis && (
                  <div className="p-3.5 rounded-xl bg-jds-primary/10 border border-jds-primary/30 text-xs flex items-start gap-2.5">
                    <Wrench className="w-4 h-4 text-jds-primary shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <strong className="text-jds-on-surface block font-semibold">
                        Diagnostic Wizard Report Pre-Populated ({currentDiagnosis.faultCode})
                      </strong>
                      <span className="text-[11px] text-jds-on-surface-variant block">
                        Diagnosed as: <strong>{renderFormattedText(currentDiagnosis.title)}</strong>. Your evaluated criteria and telemetry benchmarks have been attached below.
                      </span>
                    </div>
                  </div>
                )}

                {/* Target Product Summary Banner */}
                <div className="p-3.5 rounded-xl bg-jds-surface-container/30 border border-jds-outline-variant/30 text-xs space-y-1">
                  <div className="text-[11px] font-semibold text-jds-on-surface-variant uppercase tracking-wider">
                    Filing Claim For:
                  </div>
                  <div className="font-bold text-sm text-jds-on-surface">
                    {purchase.product_name}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-jds-on-surface-variant">
                    {purchase.serial_number && (
                      <span>
                        S/N: <strong className="font-mono">{purchase.serial_number}</strong>
                      </span>
                    )}
                    <span
                      className={
                        purchase.is_warranty_active
                          ? 'text-emerald-500 font-semibold'
                          : 'text-amber-500 font-semibold'
                      }
                    >
                      {purchase.is_warranty_active
                        ? `Active Warranty (${purchase.days_remaining} days left)`
                        : 'Expired Warranty (Inspection Request)'}
                    </span>
                  </div>
                </div>

                {claimError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{claimError}</span>
                  </div>
                )}

                {/* Case Evaluation & 1-Time Replacement Notice */}
                <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/25 text-[11px] text-jds-on-surface-variant space-y-1">
                  <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Warranty Case Evaluation Policy</span>
                  </div>
                  <p className="leading-relaxed">
                    JD Solar evaluates claims case-by-case upon bench intake at Quiapo or Cavite. Internal hardware defects are eligible for our <strong>1-time unit replacement entitlement</strong>. Physical drops, shattered glass, or unsealed ports disqualify units from free replacement.
                  </p>
                </div>

                {/* Step 1: Issue Category (Multi-Select) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-jds-on-surface">
                      1. Hardware Issue Categories *
                    </label>
                    <span className="text-[10px] font-medium text-jds-on-surface-variant">
                      {selectedCategories.length} selected
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ISSUE_CATEGORIES.map((cat) => {
                      const Icon = cat.icon
                      const isSelected = selectedCategories.includes(cat.id)
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          aria-pressed={isSelected}
                          className={`p-2.5 rounded-xl border text-left text-xs font-medium flex items-center justify-between gap-2 transition-all cursor-pointer ${isSelected
                            ? 'bg-jds-primary/10 border-jds-primary text-jds-primary shadow-2xs ring-1 ring-jds-primary/20'
                            : 'bg-jds-surface border-jds-outline-variant/40 text-jds-on-surface-variant hover:border-jds-outline-variant hover:text-jds-on-surface'
                            }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${isSelected ? 'text-jds-primary' : 'text-jds-on-surface-variant'
                                }`}
                            />
                            <span className="truncate">{cat.label}</span>
                          </div>
                          <div
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-all ${isSelected
                              ? 'bg-jds-primary border-jds-primary text-jds-on-primary'
                              : 'border-jds-outline-variant/80 bg-jds-surface'
                              }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Step 2: Description */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-jds-on-surface">
                      2. Diagnostic Report & Fault Description *
                    </label>
                    <span className="text-[10px] text-jds-on-surface-variant">Editable</span>
                  </div>
                  <textarea
                    required
                    rows={5}
                    aria-invalid={Boolean(descriptionError)}
                    aria-describedby={descriptionError ? 'claim-description-error' : undefined}
                    placeholder="Describe the observed hardware failure symptoms..."
                    value={description}
                    onChange={(e) => {
                      const next = e.target.value
                      setDescription(next)
                      if (claimError) {
                        setClaimError('')
                      }
                      if (descriptionError && next.trim()) {
                        setDescriptionError('')
                      }
                    }}
                    className={`w-full bg-jds-surface-container/30 border rounded-xl p-3 text-xs text-jds-on-surface placeholder:text-jds-on-surface-variant/40 focus:outline-none transition-colors resize-none font-sans ${descriptionError
                      ? 'border-rose-500 focus:border-rose-500 bg-rose-500/5'
                      : 'border-jds-outline-variant/50 focus:border-jds-primary'
                      }`}
                  />
                  {descriptionError && (
                    <p
                      id="claim-description-error"
                      role="alert"
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                    >
                      {descriptionError}
                    </p>
                  )}
                </div>

                {/* Step 3: Required Fault Evidence Photos */}
                <div className="space-y-2">
                  <label
                    htmlFor="claim-evidence-input"
                    className="text-xs font-semibold text-jds-on-surface flex items-center justify-between gap-2"
                  >
                    <span>
                      3. Attach Fault Evidence Photos <span className="text-rose-500">*</span>
                    </span>
                    <span className="text-[10px] text-jds-on-surface-variant">
                      Required · 1–4 photos (JPG, PNG, WebP, max 10MB)
                    </span>
                  </label>

                  <div
                    className={`border border-dashed rounded-xl p-4 text-center transition-colors relative ${
                      mediaError
                        ? 'border-rose-500 bg-rose-500/5'
                        : 'border-jds-outline-variant/60 hover:bg-jds-surface-container/20'
                    }`}
                  >
                    <input
                      id="claim-evidence-input"
                      type="file"
                      aria-label="Fault Evidence photos"
                      aria-required="true"
                      aria-invalid={mediaError ? 'true' : undefined}
                      aria-describedby={mediaError ? 'claim-evidence-error' : undefined}
                      multiple
                      accept={FAULT_EVIDENCE_ACCEPT}
                      onChange={handleFileChange}
                      disabled={files.length >= MAX_FAULT_EVIDENCE_FILES}
                      className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                    <UploadCloud className={`w-6 h-6 mx-auto mb-1 ${mediaError ? 'text-rose-500' : 'text-jds-primary'}`} />
                    <div className="text-xs font-medium text-jds-on-surface">
                      Click to upload Fault Evidence photos of indicator LED, panel surface, or lens
                    </div>
                    <div className="text-[10px] text-jds-on-surface-variant mt-0.5">
                      Required for bench inspection at Quiapo & Cavite ({files.length}/{MAX_FAULT_EVIDENCE_FILES} attached).
                    </div>
                  </div>

                  {mediaError && (
                    <p
                      id="claim-evidence-error"
                      role="alert"
                      className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                    >
                      {mediaError}
                    </p>
                  )}

                  {files.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {files.map((entry, idx) => (
                        <div
                          key={`${entry.file.name}-${idx}`}
                          className="rounded-xl overflow-hidden bg-jds-surface-container/40 border border-jds-outline-variant/30 flex flex-col"
                        >
                          {entry.previewUrl && (
                            <div className="aspect-4/3 bg-jds-surface-container overflow-hidden">
                              <img
                                src={entry.previewUrl}
                                alt={`Fault Evidence preview: ${entry.file.name}`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs">
                            <div className="min-w-0">
                              <p className="truncate text-jds-on-surface font-mono text-[11px]">
                                {entry.file.name}
                              </p>
                              <p className="text-[10px] text-jds-on-surface-variant tabular-nums">
                                {formatFileSize(entry.file.size)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveFile(idx)}
                              aria-label={`Remove ${entry.file.name}`}
                              className="text-rose-500 hover:text-rose-600 p-1 shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submit Actions */}
                <div className="pt-2 flex items-center justify-end gap-3 border-t border-jds-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => setActiveTab('wizard')}
                    className="px-4 py-2 text-xs font-medium text-jds-on-surface-variant hover:text-jds-on-surface rounded-xl transition-colors cursor-pointer"
                  >
                    Back to Troubleshooter
                  </button>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-jds-primary text-jds-on-primary hover:bg-jds-primary/90 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Submitting Claim Ticket...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Submit Warranty Claim Ticket
                      </>
                    )}
                  </button>
                </div>

              </form>
            )}

          </div>
        )}

      </div>

      {/* Safety Warning Modal */}
      {isSafetyModalOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto cursor-pointer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="safety-warning-modal-title"
          onClick={() => setIsSafetyModalOpen(false)}
        >
          <div
            className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-jds-surface border border-rose-500/40 rounded-2xl shadow-2xl p-4 sm:p-6 text-jds-on-surface space-y-5 animate-in fade-in duration-150 cursor-default"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500 block">
                  Critical Safety Advisory
                </span>
                <h3 id="safety-warning-modal-title" className="text-base sm:text-lg font-bold text-jds-on-surface">
                  WARNING: Risk of Personal Harm and System Damage
                </h3>
              </div>
            </div>

            <div className="space-y-3 text-xs text-jds-on-surface-variant leading-relaxed">
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-jds-on-surface font-semibold leading-relaxed">
                WARNING: If you do this you might get harmed or risk breaking the system more. Solar electrical equipment carries direct current circuits, high capacitor storage, and lithium battery cells that cause thermal hazards or electric shocks when mishandled.
              </div>

              <div className="p-3.5 rounded-xl bg-jds-surface-container/60 border border-jds-outline-variant/30 space-y-2">
                <span className="font-bold text-jds-on-surface block text-[11px] uppercase tracking-wider">
                  Warranty &amp; Paid Repair Policy Notice
                </span>
                <p className="text-[11px] text-jds-on-surface-variant leading-relaxed">
                  Under official JD Solar policy, damage caused by customer carelessness, cracked glass, unsealed cable entries, or unauthorized component tampering disqualifies units from free replacement. Damage resulting from manual handling or improper installation is serviced under JD Solar&apos;s Paid Repair Policy.
                </p>
                <button
                  type="button"
                  onClick={() => setIsWarrantyPolicyOpen(true)}
                  className="text-[11px] font-semibold text-jds-primary hover:underline flex items-center gap-1 cursor-pointer pt-1"
                >
                  <span>Read Warranty Terms &amp; Paid Repair Policy</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[11px] text-jds-on-surface-variant leading-relaxed">
                If the problem does not resolve with non-invasive checks, stop your work immediately. Contact the store directly or file a warranty claim for bench intake at our Quiapo or Cavite service hubs.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2.5 border-t border-jds-outline-variant/30">
              <button
                type="button"
                onClick={() => setIsSafetyModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl border border-jds-outline-variant/60 hover:bg-jds-surface-container text-xs font-semibold text-jds-on-surface cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isPreTroubleshootUnlocked) {
                    setIsPreTroubleshootUnlocked(true)
                  } else {
                    setIsActionStepsUnlocked(true)
                  }
                  setIsSafetyModalOpen(false)
                }}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer transition-colors shadow-sm"
              >
                I Understand
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2-Year Warranty and Disqualification Terms Modal */}
      <WarrantyTermsModal
        isOpen={isWarrantyPolicyOpen}
        onClose={() => setIsWarrantyPolicyOpen(false)}
        customerName={purchase?.customer_name || ''}
      />
    </div>
  )
}
