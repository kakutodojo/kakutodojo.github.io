// Generated from locales/*.po by `npm run generate:message-types`.
import '@lingui/core'

interface MessageValues {
  'common.namedGameUnavailable': { game: string | number }
  'common.noCharacterData': { game: string | number }
  'common.noSchemeData': { game: string | number }
  'controller.binding.button': { index: string | number }
  'controller.binding.dpad': { arrow: string | number }
  'controller.binding.gamepadOption': { name: string | number; index: string | number }
  'controller.binding.macros': { count: string | number }
  'controller.binding.stick': { arrow: string | number }
  'eddieinput.error.emptyMacro': { macro: string | number }
  'eddieinput.error.macroNotHoldable': { macro: string | number; definition: string | number }
  'eddieinput.error.macroNotSimultaneous': { macro: string | number }
  'eddieinput.error.recursiveMacro': { macro: string | number }
  'eddieinput.error.unknownInput': { input: string | number }
  'error.atLine': { line: string | number; message: string | number }
  'format.frameUnit': { count: number }
  'format.frames': { count: number }
  'format.milliseconds': { value: string | number }
  'gameSelection.noInputPractice': { game: string | number }
  'inputTrainer.diagnosis.causeCount': { cause: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.buttonAfterLastDirection': { button: string | number; average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.buttonAfterNamedDirection': { button: string | number; average: string | number; direction: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.buttonBeforeLastDirection': { button: string | number; average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.buttonBeforeNamedDirection': { button: string | number; average: string | number; direction: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.buttonGap': { average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.cancelLength': { move: string | number; average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.chargeHold': { input: string | number; average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.followUpGap': { average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.consistency.framesAfter': { count: number }
  'inputTrainer.diagnosis.consistency.framesBefore': { count: number }
  'inputTrainer.diagnosis.consistency.motionLength': { average: string | number; min: string | number; max: string | number; count: string | number }
  'inputTrainer.diagnosis.inspectAttempt': { number: string | number }
  'inputTrainer.diagnosis.noRecurringIssue': { total: number }
  'inputTrainer.diagnosis.noRecurringMiss': { total: string | number }
  'inputTrainer.diagnosis.recurringCloseCall': { count: string | number; total: string | number }
  'inputTrainer.diagnosis.recurringMissCause': { cause: string | number; count: string | number; total: string | number }
  'inputTrainer.diagnosis.recurringSuccessIssue': { cause: string | number; count: string | number; total: string | number }
  'inputTrainer.diagnosis.singleMissCause': { cause: string | number }
  'inputTrainer.drill.inputDelay': { frameCount: string | number }
  'inputTrainer.drill.minScore': { score: string | number }
  'inputTrainer.exercise.chargeTime': { duration: string | number }
  'inputTrainer.exercise.chargeTimeByCharacter': { duration: string | number }
  'inputTrainer.exercise.choice': { list: string | number; choice: string | number }
  'inputTrainer.exercise.countedInputs': { counted: string | number }
  'inputTrainer.exercise.inputsWithButtons': { inputs: string | number; buttons: string | number }
  'inputTrainer.exercise.missingButtons': { exercise: string | number; scheme: string | number }
  'inputTrainer.exercise.notFound': { game: string | number; scheme: string | number }
  'inputTrainer.feedback.buttonAfterCharge': { duration: string | number; allowed: string | number }
  'inputTrainer.feedback.buttonCameBeforeDirection': { button: string | number; direction: string | number }
  'inputTrainer.feedback.buttonTooEarly': { button: string | number; duration: string | number }
  'inputTrainer.feedback.buttonTooEarlyForGoal': { duration: string | number; goal: string | number }
  'inputTrainer.feedback.buttonTooLateForGoal': { duration: string | number; goal: string | number }
  'inputTrainer.feedback.chargeHeldShort': { direction: string | number; duration: string | number }
  'inputTrainer.feedback.chordSpread': { buttons: string | number; duration: string | number }
  'inputTrainer.feedback.closeCall.chord': { buttons: string | number; duration: string | number }
  'inputTrainer.feedback.closeCall.doubleTapHold': { duration: string | number }
  'inputTrainer.feedback.closeCall.doubleTapNeutral': { duration: string | number }
  'inputTrainer.feedback.closeCall.holdDuration': { input: string | number; duration: string | number }
  'inputTrainer.feedback.closeCall.motionStep': { from: string | number; to: string | number; duration: string | number }
  'inputTrainer.feedback.closeCall.namedButtonRelease': { buttons: string | number }
  'inputTrainer.feedback.closeCall.namedButtons': { buttons: string | number }
  'inputTrainer.feedback.closeCall.namedButtonsAfterCharge': { buttons: string | number }
  'inputTrainer.feedback.closeCall.tapsApart': { duration: string | number }
  'inputTrainer.feedback.closeCall.turnDuration': { duration: string | number }
  'inputTrainer.feedback.completeMotion': { motion: string | number }
  'inputTrainer.feedback.completeMotionBeforeButton': { motion: string | number; button: string | number }
  'inputTrainer.feedback.continueWithDirection': { direction: string | number }
  'inputTrainer.feedback.cueEnterCleanly': { goal: string | number }
  'inputTrainer.feedback.cueEnterTogether': { buttons: string | number }
  'inputTrainer.feedback.cueFollowGoal': { goal: string | number }
  'inputTrainer.feedback.cueForFirstTry': { cue: string | number }
  'inputTrainer.feedback.cueHoldAtLeast': { direction: string | number; required: string | number }
  'inputTrainer.feedback.cueHoldLonger': { input: string | number }
  'inputTrainer.feedback.cueIncludeDirection': { direction: string | number }
  'inputTrainer.feedback.cueMoveLater': { from: string | number; to: string | number }
  'inputTrainer.feedback.cueMoveSooner': { from: string | number; to: string | number }
  'inputTrainer.feedback.cuePressNoButtons': { goal: string | number }
  'inputTrainer.feedback.cuePressOnlyGoal': { goal: string | number }
  'inputTrainer.feedback.cuePressTogether': { buttons: string | number }
  'inputTrainer.feedback.cuePressWithDirection': { button: string | number; direction: string | number }
  'inputTrainer.feedback.cueReleaseAndPressWithDirection': { released: string | number; pressed: string | number; direction: string | number }
  'inputTrainer.feedback.cueReleaseLonger': { input: string | number }
  'inputTrainer.feedback.cueReleaseSooner': { input: string | number }
  'inputTrainer.feedback.cueReleaseWithDirection': { button: string | number; direction: string | number }
  'inputTrainer.feedback.cueTapAgainLater': { direction: string | number }
  'inputTrainer.feedback.cueTapAgainSooner': { direction: string | number }
  'inputTrainer.feedback.cueUseCounted': { counted: string | number }
  'inputTrainer.feedback.cueWaitBeforeButton': { button: string | number }
  'inputTrainer.feedback.directionAfterButton': { duration: string | number; allowed: string | number }
  'inputTrainer.feedback.directionWithNotation': { label: string | number; notation: string | number }
  'inputTrainer.feedback.earlyPressFrames': { frames: string | number }
  'inputTrainer.feedback.extraButtonPressed': { button: string | number }
  'inputTrainer.feedback.extraButtonsPressed': { count: string | number; buttons: string | number }
  'inputTrainer.feedback.failedTry': { number: string | number; text: string | number }
  'inputTrainer.feedback.firstTapHeldTooLong': { duration: string | number; allowed: string | number }
  'inputTrainer.feedback.followUpTooEarly': { duration: string | number }
  'inputTrainer.feedback.followUpTooLate': { duration: string | number }
  'inputTrainer.feedback.gotNamedMove': { move: string | number }
  'inputTrainer.feedback.holdMissed': { input: string | number; duration: string | number }
  'inputTrainer.feedback.holdTooLong': { duration: string | number; difference: string | number }
  'inputTrainer.feedback.holdTooShort': { duration: string | number; difference: string | number }
  'inputTrainer.feedback.inputTooEarlyForGoal': { duration: string | number; goal: string | number }
  'inputTrainer.feedback.inputTooLateForGoal': { duration: string | number; goal: string | number }
  'inputTrainer.feedback.lastPressCountWorked': { button: string | number; count: number; duration: string | number }
  'inputTrainer.feedback.lengthAboveShortest': { move: string | number; duration: string | number; minFrames: string | number }
  'inputTrainer.feedback.missingDirection': { direction: string | number }
  'inputTrainer.feedback.motionSlowAfterDirection': { duration: string | number; direction: string | number }
  'inputTrainer.feedback.motionTooSlow': { duration: string | number; allowed: string | number }
  'inputTrainer.feedback.motionTransitionTooSlow': { from: string | number; to: string | number; duration: string | number; allowed: string | number }
  'inputTrainer.feedback.namedButtonsApart': { buttons: string | number; duration: string | number; allowed: string | number }
  'inputTrainer.feedback.namedButtonsTooEarlyForGoal': { buttons: string | number; duration: string | number; goal: string | number }
  'inputTrainer.feedback.namedButtonsTooLateForGoal': { buttons: string | number; duration: string | number; goal: string | number }
  'inputTrainer.feedback.namedMoveHasPriority': { goal: string | number; move: string | number }
  'inputTrainer.feedback.neededTries': { number: string | number }
  'inputTrainer.feedback.neutralBetweenTapsTooLong': { duration: string | number; allowed: string | number }
  'inputTrainer.feedback.nextInput': { buttons: string | number }
  'inputTrainer.feedback.openHold': { input: string | number; duration: string | number }
  'inputTrainer.feedback.otherMoveHasPriority': { goal: string | number }
  'inputTrainer.feedback.partButtonEarly': { button: string | number; duration: string | number }
  'inputTrainer.feedback.partButtonLate': { button: string | number; duration: string | number }
  'inputTrainer.feedback.partHoldLong': { input: string | number; duration: string | number }
  'inputTrainer.feedback.partHoldShort': { input: string | number; duration: string | number }
  'inputTrainer.feedback.partReleaseEarly': { button: string | number; duration: string | number }
  'inputTrainer.feedback.partReleaseLate': { button: string | number; duration: string | number }
  'inputTrainer.feedback.pressButtonsAfterMotion': { buttons: string | number }
  'inputTrainer.feedback.pressButtonsNext': { buttons: string | number }
  'inputTrainer.feedback.pressButtonsTogether': { buttons: string | number }
  'inputTrainer.feedback.pressMissed': { input: string | number; duration: string | number }
  'inputTrainer.feedback.releaseMissed': { input: string | number; duration: string | number }
  'inputTrainer.feedback.scored': { goal: string | number; score: string | number }
  'inputTrainer.feedback.secondPressWorked': { button: string | number; duration: string | number }
  'inputTrainer.feedback.secondTapEarly': { direction: string | number; duration: string | number }
  'inputTrainer.feedback.secondTapLate': { direction: string | number; duration: string | number }
  'inputTrainer.feedback.shortestLength': { move: string | number; duration: string | number }
  'inputTrainer.feedback.startWithDirection': { direction: string | number }
  'inputTrainer.feedback.successfulTry': { number: string | number; text: string | number }
  'inputTrainer.feedback.tapAgain': { direction: string | number }
  'inputTrainer.feedback.tapsApart': { duration: string | number; allowed: string | number }
  'inputTrainer.feedback.transitionEarly': { from: string | number; to: string | number; duration: string | number }
  'inputTrainer.feedback.transitionSlow': { from: string | number; to: string | number; duration: string | number }
  'inputTrainer.feedback.tryNumber': { number: string | number }
  'inputTrainer.feedback.wrongInput': { used: string | number; counted: string | number }
  'inputTrainer.history.attempt': { number: string | number }
  'inputTrainer.inspector.attemptFailed': { number: string | number }
  'inputTrainer.inspector.attemptSucceeded': { number: string | number }
  'inputTrainer.inspector.attemptSucceededWithGrade': { number: string | number; grade: string | number }
  'inputTrainer.inspector.score': { score: string | number }
  'inputTrainer.options.attemptIntervalRangeError': { min: string | number; max: string | number }
  'inputTrainer.options.moveTimeTooShort': { seconds: number }
  'inputTrainer.options.resetOption': { option: string | number }
  'inputTrainer.settings.gameTitle': { game: string | number }
  'inputTrainer.stage.buttonEarly': { input: string | number; duration: string | number }
  'inputTrainer.stage.buttonLate': { input: string | number; duration: string | number }
  'inputTrainer.stage.buttonsApart': { input: string | number; duration: string | number }
  'inputTrainer.stage.firstHold': { input: string | number; duration: string | number }
  'inputTrainer.stage.followUpEarly': { duration: string | number }
  'inputTrainer.stage.followUpLate': { duration: string | number }
  'inputTrainer.stage.gapFromPrevious': { duration: string | number }
  'inputTrainer.stage.gapMargin': { duration: string | number }
  'inputTrainer.stage.holdTooLong': { input: string | number; duration: string | number }
  'inputTrainer.stage.holdTooShort': { input: string | number; duration: string | number }
  'inputTrainer.stage.motionLength': { duration: string | number }
  'inputTrainer.stage.motionSlowAfterDirection': { duration: string | number; direction: string | number }
  'inputTrainer.stage.moveCanceledEarly': { input: string | number; duration: string | number }
  'inputTrainer.stage.moveCanceledLate': { input: string | number; duration: string | number }
  'inputTrainer.stage.openHold': { input: string | number; duration: string | number }
  'inputTrainer.stage.secondTapEarly': { input: string | number; duration: string | number }
  'inputTrainer.stage.secondTapLate': { input: string | number; duration: string | number }
  'inputTrainer.stage.strayDirection': { input: string | number; duration: string | number }
  'inputTrainer.stage.transitionEarly': { from: string | number; to: string | number; duration: string | number }
  'inputTrainer.stage.transitionSlow': { from: string | number; to: string | number; duration: string | number }
  'inputTrainer.status.successCount': { successes: string | number; attempts: string | number }
  'inputTrainer.summary.successCount': { successes: string | number; attempts: string | number }
  'inputTrainer.timeline.addInputDelay': { delay: string | number }
  'inputTrainer.timeline.barHelp': { delay: string | number }
  'inputTrainer.timeline.buttonWindow': { start: string | number; end: string | number }
  'inputTrainer.timeline.delayedBarHelp': { delay: string | number }
  'inputTrainer.timeline.heldOverLimit': { seconds: string | number }
  'inputTrainer.timeline.heldOverLimitHelp': { seconds: number }
  'inputTrainer.timeline.heldOverLimitTitle': { seconds: number }
  'inputTrainer.timing.buttonAfterDirection': { delay: string | number }
  'inputTrainer.timing.buttonBeforeDirection': { delay: string | number }
  'inputTrainer.timing.buttonBeforeDirectionCount': { earlyCount: string | number; count: number }
  'inputTrainer.timing.buttonGapResults': { results: string | number }
  'inputTrainer.timing.firstButtonCount': { button: string | number; firstCount: string | number; count: string | number }
  'inputTrainer.timing.gap': { second: string | number; gap: string | number; first: string | number }
  'inputTrainer.timing.gapWithResult': { second: string | number; gap: string | number; first: string | number; result: string | number }
  'inputTrainer.timing.heldTogether': { controls: string | number; duration: string | number }
  'inputTrainer.timing.neverHeldTogether': { controls: string | number; gap: string | number }
  'inputTrainer.timing.noOverlapCount': { controls: string | number; missedCount: string | number; count: number }
  'inputTrainer.timing.releasedOnPress': { controls: string | number }
  'inputTrainer.timingStats.heldTogether': { controls: string | number }
  'language.loadFailed': { language: string | number }
  'training.actions.buttonAction': { button: string | number }
  'training.bindings.bindButton': { button: string | number }
  'training.compactInputs.hold': { input: string | number }
  'training.compactInputs.release': { input: string | number }
  'training.editor.itemDescription': { title: string | number }
  'training.gameSettings.gameTitle': { game: string | number }
  'training.games.choose': { game: string | number }
  'training.history.selectedPath': { duration: string | number }
  'training.mixup.numbered': { number: string | number }
  'training.mixup.numberedOption': { number: string | number }
  'training.mixup.optionLabel': { mixup: string | number; option: string | number }
  'training.page.gameTitle': { game: string | number }
  'training.page.startingSide': { side: string | number }
  'training.playback.cannotGenerate': { reason: string | number }
  'training.playback.mixupLocation': { section: string | number; mixup: string | number; option: string | number }
  'training.playback.pathProbability': { percentage: string | number }
  'training.playback.seconds': { value: string | number }
  'training.playback.sequenceLocation': { section: string | number; sequence: string | number }
  'training.playback.unboundAction': { location: string | number; action: string | number }
  'training.playback.wrongConfigPath': { path: string | number }
  'training.preview.mixupCompactInputs': { mixup: string | number }
  'training.preview.wait': { duration: string | number }
  'training.resetShortcut.bindModifier': { modifier: string | number }
  'training.resetShortcut.buttonInUse': { modifier: string | number }
  'training.resetShortcut.sameAsModifier': { modifier: string | number }
  'training.resetShortcut.useModifier': { modifier: string | number }
  'training.schema.optionSummary': { number: string | number; label: string | number; percentage: string | number; selected: string | number; iterations: string | number }
  'training.schema.repeatSection': { loops: number }
  'training.schema.repeatSequence': { loops: number }
  'training.schema.repeatSequencePerSelection': { loops: number }
  'training.schema.repeats': { loops: number }
  'training.schema.repeatsPerSelection': { loops: number }
  'training.schema.sectionInputs': { section: string | number }
  'training.schema.selectedCount': { selected: string | number; iterations: string | number }
  'training.schema.selectedIterations': { selected: string | number; iterations: string | number }
  'training.section.blocks': { section: string | number }
  'training.section.iteration': { iteration: string | number }
  'training.section.numbered': { number: string | number }
  'training.sequence.numbered': { number: string | number }
  'training.sequence.weightHelp': { weight: string | number; total: string | number; percentage: string | number }
  'training.setup.gameTitle': { game: string | number }
  'training.specialActions.addAction': { action: string | number }
}

declare module '@lingui/core' {
  interface Register {
    // Messages with values require the overload below.
    messageIds:
      | 'appSettings.help'
      | 'common.backToDojo'
      | 'common.changeGame'
      | 'common.character'
      | 'common.controlScheme'
      | 'common.controller'
      | 'common.gameNotFound'
      | 'common.gameUnavailable'
      | 'common.gamepad'
      | 'common.inputPractice'
      | 'common.pageError'
      | 'common.pageErrorHelp'
      | 'common.pageNavigation'
      | 'common.pageNotFound'
      | 'common.pageNotFoundHelp'
      | 'common.settings'
      | 'common.sourceCode'
      | 'common.trainingSetup'
      | 'controller.binding.assignGamepad'
      | 'controller.binding.assignGamepadHelp'
      | 'controller.binding.assignedGamepad'
      | 'controller.binding.attackButtons'
      | 'controller.binding.bindGamepadButton'
      | 'controller.binding.connectGamepad'
      | 'controller.binding.gamepadHelp'
      | 'controller.binding.gamepadTitle'
      | 'controller.binding.generalAndDirections'
      | 'controller.binding.keyboardHelp'
      | 'controller.binding.keyboardTitle'
      | 'controller.binding.noGamepad'
      | 'controller.binding.pressButton'
      | 'controller.binding.pressKey'
      | 'controller.binding.unassigned'
      | 'controller.control.down'
      | 'controller.control.left'
      | 'controller.control.right'
      | 'controller.control.startDrill'
      | 'controller.control.up'
      | 'controller.history.empty'
      | 'controller.history.title'
      | 'controller.live.title'
      | 'eddieinput.error.waitTooShort'
      | 'error.unparsedInput'
      | 'gameSelection.inputPracticeHelp'
      | 'gameSelection.title'
      | 'gameSelection.trainingHelp'
      | 'home.help'
      | 'home.inputPracticeHelp'
      | 'home.options'
      | 'home.setupHelp'
      | 'home.startPractice'
      | 'home.startSetup'
      | 'home.welcome'
      | 'inputTrainer.controllerSettings.bindingsTitle'
      | 'inputTrainer.controllerSettings.directionDisplay'
      | 'inputTrainer.controllerSettings.directionStyle.gatedStick'
      | 'inputTrainer.controllerSettings.directionStyle.pad'
      | 'inputTrainer.controllerSettings.directionStyle.stick'
      | 'inputTrainer.controllerSettings.displayTitle'
      | 'inputTrainer.controllerSettings.resetBindings'
      | 'inputTrainer.diagnosis.cause.buttonReleasedTooEarly'
      | 'inputTrainer.diagnosis.cause.chordSpread'
      | 'inputTrainer.diagnosis.cause.closeCall'
      | 'inputTrainer.diagnosis.cause.doubleTapHoldTooLong'
      | 'inputTrainer.diagnosis.cause.doubleTapStrayDirection'
      | 'inputTrainer.diagnosis.cause.earlyButton'
      | 'inputTrainer.diagnosis.cause.earlyPress'
      | 'inputTrainer.diagnosis.cause.earlySecondTap'
      | 'inputTrainer.diagnosis.cause.earlyTransition'
      | 'inputTrainer.diagnosis.cause.extraButtons'
      | 'inputTrainer.diagnosis.cause.followUpTooLate'
      | 'inputTrainer.diagnosis.cause.holdTooLong'
      | 'inputTrainer.diagnosis.cause.holdTooShort'
      | 'inputTrainer.diagnosis.cause.incompleteMotion'
      | 'inputTrainer.diagnosis.cause.inputNotCompleted'
      | 'inputTrainer.diagnosis.cause.inputTooShort'
      | 'inputTrainer.diagnosis.cause.lateButton'
      | 'inputTrainer.diagnosis.cause.lateCancel'
      | 'inputTrainer.diagnosis.cause.lateSecondTap'
      | 'inputTrainer.diagnosis.cause.missingButton'
      | 'inputTrainer.diagnosis.cause.movePriorityClash'
      | 'inputTrainer.diagnosis.cause.neededRetry'
      | 'inputTrainer.diagnosis.cause.noInput'
      | 'inputTrainer.diagnosis.cause.skippedDirection'
      | 'inputTrainer.diagnosis.cause.slowMotion'
      | 'inputTrainer.diagnosis.cause.startedBeforeGo'
      | 'inputTrainer.diagnosis.cause.wrongChosenInput'
      | 'inputTrainer.diagnosis.causesList'
      | 'inputTrainer.diagnosis.otherCauses'
      | 'inputTrainer.diagnosis.timingNotes'
      | 'inputTrainer.drill.gamepadStartButton'
      | 'inputTrainer.drill.retry'
      | 'inputTrainer.drill.retryAsPlayerOne'
      | 'inputTrainer.drill.retryAsPlayerTwo'
      | 'inputTrainer.drill.start'
      | 'inputTrainer.drill.stop'
      | 'inputTrainer.exercise.instructions'
      | 'inputTrainer.exercise.unavailable'
      | 'inputTrainer.feedback.buttonReleasedTooEarly'
      | 'inputTrainer.feedback.closeCall.button'
      | 'inputTrainer.feedback.closeCall.buttonAfterCharge'
      | 'inputTrainer.feedback.closeCall.cancel'
      | 'inputTrainer.feedback.closeCall.followUp'
      | 'inputTrainer.feedback.closeCall.secondTap'
      | 'inputTrainer.feedback.cueCancelSooner'
      | 'inputTrainer.feedback.cueCompleteMotionFaster'
      | 'inputTrainer.feedback.cueFirstTry'
      | 'inputTrainer.feedback.cueFollowUpLater'
      | 'inputTrainer.feedback.cueFollowUpSooner'
      | 'inputTrainer.feedback.cueKeepButtonHeld'
      | 'inputTrainer.feedback.cuePressAfterChargeSooner'
      | 'inputTrainer.feedback.cuePressButtonLater'
      | 'inputTrainer.feedback.cuePressButtonSooner'
      | 'inputTrainer.feedback.cueReturnToNeutral'
      | 'inputTrainer.feedback.cueSecondTapSooner'
      | 'inputTrainer.feedback.cueWaitForGo'
      | 'inputTrainer.feedback.framePerfect'
      | 'inputTrainer.feedback.gotOtherMove'
      | 'inputTrainer.feedback.grade.fair'
      | 'inputTrainer.feedback.grade.good'
      | 'inputTrainer.feedback.grade.nearPerfect'
      | 'inputTrainer.feedback.grade.perfect'
      | 'inputTrainer.feedback.grade.sloppy'
      | 'inputTrainer.feedback.inputNotCompleted'
      | 'inputTrainer.feedback.noButtonAfterMotion'
      | 'inputTrainer.feedback.noInput'
      | 'inputTrainer.feedback.notRequiredInput'
      | 'inputTrainer.feedback.onlyNeutralBetweenTaps'
      | 'inputTrainer.feedback.pressAgain'
      | 'inputTrainer.feedback.scoreTooLow'
      | 'inputTrainer.feedback.startedBeforeGo'
      | 'inputTrainer.feedback.success'
      | 'inputTrainer.feedback.timeRanOut'
      | 'inputTrainer.feedback.tooEarly'
      | 'inputTrainer.feedback.tooShort'
      | 'inputTrainer.feedback.tryAgain'
      | 'inputTrainer.inspector.attempts'
      | 'inputTrainer.inspector.details'
      | 'inputTrainer.inspector.empty'
      | 'inputTrainer.inspector.enteredInput'
      | 'inputTrainer.inspector.frameByFrame'
      | 'inputTrainer.inspector.nothingEntered'
      | 'inputTrainer.inspector.stageCompleted'
      | 'inputTrainer.inspector.stageIgnored'
      | 'inputTrainer.inspector.stageNotCompleted'
      | 'inputTrainer.inspector.stageResults'
      | 'inputTrainer.inspector.title'
      | 'inputTrainer.navigation.allExercises'
      | 'inputTrainer.navigation.backToDrill'
      | 'inputTrainer.navigation.backToOptions'
      | 'inputTrainer.options.anyButton'
      | 'inputTrainer.options.anyCharacter'
      | 'inputTrainer.options.anyInput'
      | 'inputTrainer.options.attemptInterval'
      | 'inputTrainer.options.attemptIntervalFixed'
      | 'inputTrainer.options.attemptIntervalMax'
      | 'inputTrainer.options.attemptIntervalMin'
      | 'inputTrainer.options.attemptIntervalMode'
      | 'inputTrainer.options.attemptIntervalRandom'
      | 'inputTrainer.options.countedButtons'
      | 'inputTrainer.options.countedInputs'
      | 'inputTrainer.options.customizeDrill'
      | 'inputTrainer.options.inputDelay'
      | 'inputTrainer.options.minScore'
      | 'inputTrainer.options.moveTime'
      | 'inputTrainer.options.playerSide'
      | 'inputTrainer.options.reps'
      | 'inputTrainer.options.returnToDrill'
      | 'inputTrainer.options.shownPanels'
      | 'inputTrainer.options.title'
      | 'inputTrainer.picker.exercises'
      | 'inputTrainer.picker.generalMotions'
      | 'inputTrainer.picker.help'
      | 'inputTrainer.picker.noResults'
      | 'inputTrainer.picker.search'
      | 'inputTrainer.picker.searchPlaceholder'
      | 'inputTrainer.picker.title'
      | 'inputTrainer.pressStats.allAttemptsNote'
      | 'inputTrainer.pressStats.allButtons'
      | 'inputTrainer.pressStats.allDirections'
      | 'inputTrainer.pressStats.input'
      | 'inputTrainer.pressStats.presses'
      | 'inputTrainer.pressStats.title'
      | 'inputTrainer.searchSelect.noMatch'
      | 'inputTrainer.settings.drillDefaults'
      | 'inputTrainer.settings.help'
      | 'inputTrainer.settings.historyRows'
      | 'inputTrainer.settings.moveNotation'
      | 'inputTrainer.settings.notation.arrows'
      | 'inputTrainer.settings.notation.letters'
      | 'inputTrainer.settings.notation.motionIcons'
      | 'inputTrainer.settings.notation.numpad'
      | 'inputTrainer.settings.restoreDefaults'
      | 'inputTrainer.settings.title'
      | 'inputTrainer.share.copied'
      | 'inputTrainer.share.copyLink'
      | 'inputTrainer.share.link'
      | 'inputTrainer.share.selectLink'
      | 'inputTrainer.stage.idealCancel'
      | 'inputTrainer.stage.idealInputs'
      | 'inputTrainer.stats.average'
      | 'inputTrainer.stats.longest'
      | 'inputTrainer.stats.shortest'
      | 'inputTrainer.status.complete'
      | 'inputTrainer.status.countdown'
      | 'inputTrainer.status.go'
      | 'inputTrainer.status.hintActive'
      | 'inputTrainer.status.hintCountdown'
      | 'inputTrainer.status.hintReady'
      | 'inputTrainer.status.inputToEnter'
      | 'inputTrainer.status.ready'
      | 'inputTrainer.status.rep'
      | 'inputTrainer.status.stopped'
      | 'inputTrainer.status.streak'
      | 'inputTrainer.status.successes'
      | 'inputTrainer.status.timeLeft'
      | 'inputTrainer.status.title'
      | 'inputTrainer.status.waitForGo'
      | 'inputTrainer.status.waitForNext'
      | 'inputTrainer.summary.averageHit'
      | 'inputTrainer.summary.averageLength'
      | 'inputTrainer.summary.averageMiss'
      | 'inputTrainer.summary.bestStreak'
      | 'inputTrainer.summary.fastest'
      | 'inputTrainer.summary.lengthNote'
      | 'inputTrainer.summary.score'
      | 'inputTrainer.summary.scoreNote'
      | 'inputTrainer.summary.statistics'
      | 'inputTrainer.summary.stopped'
      | 'inputTrainer.summary.title'
      | 'inputTrainer.timeline.afterMoveHelp'
      | 'inputTrainer.timeline.buttonWindowHelp'
      | 'inputTrainer.timeline.columnHelp'
      | 'inputTrainer.timeline.evidenceMarkerHelp'
      | 'inputTrainer.timeline.fadedBarHelp'
      | 'inputTrainer.timeline.gameRow'
      | 'inputTrainer.timeline.gamepadPrecisionHelp'
      | 'inputTrainer.timeline.scrollArea'
      | 'inputTrainer.timeline.title'
      | 'inputTrainer.timing.alwaysWorks'
      | 'inputTrainer.timing.sometimesWorks'
      | 'inputTrainer.timing.tooLate'
      | 'inputTrainer.timingStats.allAttemptsNote'
      | 'inputTrainer.timingStats.betweenButtons'
      | 'inputTrainer.timingStats.directionToButton'
      | 'inputTrainer.timingStats.inputs'
      | 'inputTrainer.timingStats.times'
      | 'inputTrainer.timingStats.title'
      | 'language.title'
      | 'playbackConfig.error.emptyFile'
      | 'playbackConfig.error.emptyMixup'
      | 'playbackConfig.error.invalidLoopCount'
      | 'playbackConfig.error.missingActions'
      | 'playbackConfig.error.missingConfigPath'
      | 'playbackConfig.error.missingEndloop'
      | 'playbackConfig.error.missingEndmix'
      | 'playbackConfig.error.missingLoopCount'
      | 'playbackConfig.error.missingOptionOrEndmix'
      | 'playbackConfig.error.missingOptionWeight'
      | 'playbackConfig.error.nestedLoop'
      | 'playbackConfig.error.nestedMixup'
      | 'playbackConfig.error.unexpectedEnd'
      | 'playbackConfig.error.unexpectedKeyword'
      | 'theme.option.dark'
      | 'theme.option.light'
      | 'theme.option.system'
      | 'theme.title'
      | 'training.actions.addActionInput'
      | 'training.actions.addInput'
      | 'training.actions.availableButtons'
      | 'training.actions.builderTitle'
      | 'training.actions.buttons'
      | 'training.actions.close'
      | 'training.bindings.analogStick'
      | 'training.bindings.gamepadLabels'
      | 'training.bindings.keyboard'
      | 'training.bindings.layout.leverless'
      | 'training.bindings.layout.stick'
      | 'training.bindings.layout.wasd'
      | 'training.bindings.layoutLabel.gamepad'
      | 'training.bindings.layoutLabel.keyboard'
      | 'training.bindings.layoutLabel.leverless'
      | 'training.bindings.layoutLabel.stick'
      | 'training.bindings.layoutLabel.wasd'
      | 'training.bindings.layoutTitle'
      | 'training.bindings.startBinding'
      | 'training.bindings.title'
      | 'training.config.download'
      | 'training.config.path'
      | 'training.config.preview'
      | 'training.config.restore'
      | 'training.directions.action'
      | 'training.directions.inputs'
      | 'training.directions.title'
      | 'training.editor.loops'
      | 'training.gameSettings.defaultPressLength'
      | 'training.games.availableNow'
      | 'training.games.comingSoon'
      | 'training.games.inputPracticeHelp'
      | 'training.games.title'
      | 'training.header.backToTraining'
      | 'training.header.gameSettings'
      | 'training.header.generator'
      | 'training.header.settingsHelp'
      | 'training.header.setupHelp'
      | 'training.history.empty'
      | 'training.history.total'
      | 'training.macros.empty'
      | 'training.macros.keep'
      | 'training.macros.title'
      | 'training.mixup.addOption'
      | 'training.mixup.description'
      | 'training.mixup.remove'
      | 'training.page.notationHelp'
      | 'training.page.ready'
      | 'training.playback.branchSelections'
      | 'training.playback.chooseFileName'
      | 'training.playback.clear'
      | 'training.playback.load'
      | 'training.playback.save'
      | 'training.playback.title'
      | 'training.playback.unreadableFile'
      | 'training.playerSide.one'
      | 'training.playerSide.two'
      | 'training.pressType.hold'
      | 'training.pressType.press'
      | 'training.pressType.release'
      | 'training.preview.compactInputs'
      | 'training.preview.empty'
      | 'training.preview.graphTitle'
      | 'training.preview.highlightMixups'
      | 'training.preview.highlightMixupsHelp'
      | 'training.preview.title'
      | 'training.previewMode.compact'
      | 'training.previewMode.compactHelp'
      | 'training.previewMode.full'
      | 'training.previewMode.fullHelp'
      | 'training.previewMode.graph'
      | 'training.previewMode.graphHelp'
      | 'training.previewMode.schema'
      | 'training.previewMode.schemaHelp'
      | 'training.previewMode.title'
      | 'training.previewMode.view'
      | 'training.resetShortcut.button'
      | 'training.resetShortcut.notSet'
      | 'training.resetShortcut.title'
      | 'training.schema.title'
      | 'training.section.add'
      | 'training.section.addSequence'
      | 'training.section.description'
      | 'training.section.listTitle'
      | 'training.section.remove'
      | 'training.sequence.addAlternative'
      | 'training.sequence.addInput'
      | 'training.sequence.description'
      | 'training.sequence.hideControls'
      | 'training.sequence.input'
      | 'training.sequence.remove'
      | 'training.sequence.weight'
      | 'training.setup.startingSide'
      | 'training.specialActions.addWait'
      | 'training.specialActions.title'
      | 'training.specialActions.waitFrames'
  }

  interface I18n {
    _<Id extends keyof MessageValues>(id: Id, values: MessageValues[Id]): string
  }
}
