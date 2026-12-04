import { expect, test, type Page } from 'playwright/test'
import { MINIMUM_TOUCH_TARGET_PX, RESPONSIVE_VIEWPORTS, VIEWPORTS, expectNoElementOverflow, expectNoHorizontalOverflow } from './responsive-assertions'
import { E2E_LABELS, GAME_CASES, PLAYBACK_SELECTORS, PLAYBACK_TEXT_MIME_TYPE, PREVIEW_MODE_LABELS, openSf6Generator } from './support'
import { expectContinuousGraphHighlight } from './graph-highlight-assertions'

const INLINE_BRANCH_COUNT = 3
const DROPDOWN_BRANCH_COUNT = 9
const SUBPIXEL_ALIGNMENT_TOLERANCE_PX = 0.5
const CONNECTOR_ALIGNMENT_TOLERANCE_PX = 1

const BRANCH_DESCRIPTIONS = [
  'Light punch followed by a very long description to distinguish this branch',
  'Medium punch followed by a very long description to distinguish this branch',
  'Heavy punch followed by a very long description to distinguish this branch',
]

async function loadBranches(page: Page, optionCount: number) {
  await openSf6Generator(page)
  const options = Array.from({ length: optionCount }, (_, index) => {
    const description = BRANCH_DESCRIPTIONS[index] ?? `Branch ${index + 1} with a detailed description`
    const source = index === 1 ? 'MP' : 'LP'
    return `# ${description}\noption 1\n${source}`
  }).join('\n')
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles({
    name: 'branches.txt',
    mimeType: PLAYBACK_TEXT_MIME_TYPE,
    buffer: Buffer.from(`${GAME_CASES.sf6.configName}\nloop 2\nstartmix\n${options}\nendmix\nendloop`),
  })
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await expect(preview.locator('.preview-mode button')).toHaveText([PREVIEW_MODE_LABELS.full, PREVIEW_MODE_LABELS.compact, PREVIEW_MODE_LABELS.graph, PREVIEW_MODE_LABELS.schema])
  await expect(preview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  await preview.locator(PLAYBACK_SELECTORS.branchSelectionsToggle).click()
  return preview
}

test('wraps readable branch buttons and keeps iteration selections independent', async ({ page }) => {
  const preview = await loadBranches(page, INLINE_BRANCH_COUNT)
  const branchGroups = preview.locator('.mixup-preview')
  await expect(branchGroups).toHaveCount(2)
  const secondOption = branchGroups.first().getByRole('button', { name: `${BRANCH_DESCRIPTIONS[1]} · 33%`, exact: true })

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoElementOverflow(preview.locator('.playback-selections'), 'Branch selections')
    for (const group of await branchGroups.all()) {
      await expectNoElementOverflow(group.locator('.mixup-options'), 'Branch options')
      for (const button of await group.getByRole('button').all()) {
        await expectNoElementOverflow(button, 'Branch label', { vertical: true })
        expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(MINIMUM_TOUCH_TARGET_PX)
      }
    }
    await expectNoHorizontalOverflow(page)
  }

  await secondOption.click()
  await expect(secondOption).toHaveAttribute('aria-pressed', 'true')
  await expect(branchGroups.last().getByRole('button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(preview.locator('.preview-compact-content .compact-input-action')).toHaveText(['MP', 'LP'])

  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
  await expect(preview.locator('.input-schema-lane.is-selected')).toHaveCount(2)
  const positions = await preview.evaluate((element) => {
    const host = element as unknown as { querySelector: (selector: string) => { getBoundingClientRect: () => { top: number; bottom: number } } }
    return {
      controlsBottom: host.querySelector('.playback-selections').getBoundingClientRect().bottom,
      schemaTop: host.querySelector('.input-schema').getBoundingClientRect().top,
    }
  })
  expect(positions.controlsBottom).toBeLessThanOrEqual(positions.schemaTop)
})

test('uses compact dropdowns for large branch sets and shares selections across previews', async ({ page }) => {
  const preview = await loadBranches(page, DROPDOWN_BRANCH_COUNT)
  const selectors = preview.locator('.mixup-select-control select')
  await expect(selectors).toHaveCount(2)
  await expect(preview.locator('.mixup-option')).toHaveCount(0)
  await expect(selectors.first().locator('option')).toHaveCount(DROPDOWN_BRANCH_COUNT)
  const secondOptionValue = await selectors.first().locator('option').nth(1).getAttribute('value')
  await selectors.first().selectOption(secondOptionValue!)
  await expect(preview.locator('.preview-compact-content .compact-input-action')).toHaveText(['MP', 'LP'])
  await expect(preview.locator('.mixup-select-control .mixup-selection-description').first()).toHaveText(BRANCH_DESCRIPTIONS[1])

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoElementOverflow(preview.locator('.playback-selections'), 'Large branch selections')
    await expectNoHorizontalOverflow(page)
  }

  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(preview.locator('.preview-graph-content .compact-input-action')).toHaveText(['MP', 'LP'])
  const sectionPreview = page.locator(PLAYBACK_SELECTORS.sectionPreview)
  await sectionPreview.locator(PLAYBACK_SELECTORS.toggle).click()
  await expect(sectionPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.full, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await sectionPreview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  await sectionPreview.locator(PLAYBACK_SELECTORS.branchSelectionsToggle).click()
  await expect(sectionPreview.locator('.mixup-select-control select').first()).toHaveValue(secondOptionValue!)
  await expect(sectionPreview.locator('.preview-compact-content .compact-input-action')).toHaveText(['MP', 'LP'])
})

test('counts branch selections across iterations separately from sequence repeats', async ({ page }) => {
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles(GAME_CASES.sf6.playbackFixture)
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
  const mixups = preview.locator('.input-schema-mixup')
  const firstMixupCounts = mixups.first().locator('.input-schema-lane-selection')
  const secondMixupCounts = mixups.last().locator('.input-schema-lane-selection')
  await expect(firstMixupCounts).toHaveText(['2/2 selected', '0/2 selected', '0/2 selected'])
  await expect(secondMixupCounts).toHaveText(['2/2 selected', '0/2 selected'])
  await expect(mixups.last().locator('.input-schema-loop-badge')).toHaveText('↻ ×3')
  await expect(mixups.last().locator('.input-schema-loop-badge')).toHaveAttribute('title', 'Repeat this sequence 3 times per selection.')
  await expect(mixups.last().getByLabel('Repeats 3 times per selection', { exact: true })).toBeVisible()

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoHorizontalOverflow(page)
  }

  await preview.locator(PLAYBACK_SELECTORS.branchSelectionsToggle).click()
  const choices = preview.locator('.mixup-options')
  await choices.first().getByRole('button').nth(1).click()
  await expect(firstMixupCounts).toHaveText(['1/2 selected', '1/2 selected', '0/2 selected'])
  await expect(secondMixupCounts).toHaveText(['2/2 selected', '0/2 selected'])

  await choices.last().getByRole('button').nth(1).click()
  await expect(secondMixupCounts).toHaveText(['1/2 selected', '1/2 selected'])
  await expect(mixups.last().locator('.input-schema-loop-badge')).toHaveText('↻ ×3')

  await page.locator('.input-section').nth(1).locator(':scope > .section-header input[type="number"]').fill('1')
  await expect(firstMixupCounts).toHaveText(['0/1 selected', '1/1 selected', '0/1 selected'])
  await expect(secondMixupCounts).toHaveText(['1/1 selected', '0/1 selected'])
})

test('places repeat badges consistently at the top-right of sections, sequences, and options', async ({ page }) => {
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles({
    name: 'repeat-badges.txt',
    mimeType: PLAYBACK_TEXT_MIME_TYPE,
    buffer: Buffer.from([
      GAME_CASES.sf6.configName,
      'loop 2',
      '# Opening sequence',
      'LP W4',
      'startmix',
      '# Repeated option',
      'option 1',
      'loop 3',
      'MP W2',
      'endloop',
      '# Other option',
      'option 1',
      'HK',
      'endmix',
      'endloop',
    ].join('\n')),
  })
  await page.getByRole('button', { name: '+ Add section', exact: true }).click()
  const repeatedSequence = page.locator('.sequence-panel').last()
  await repeatedSequence.getByLabel(E2E_LABELS.eddieinputSequence).fill('LP W4')
  await repeatedSequence.getByLabel(E2E_LABELS.eddieinputSequence).blur()
  await repeatedSequence.getByLabel('Loops', { exact: true }).fill('3')
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
  const badges = preview.locator('.input-schema-loop-badge')
  await expect(badges).toHaveText(['↻ ×2', '↻ ×3', '↻ ×3'])

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    const positions = await badges.evaluateAll((elements) => elements.map((element) => {
      type BadgeElement = {
        parentElement: { closest: (selector: string) => BadgeElement }
        getBoundingClientRect: () => { top: number; right: number }
      }
      const badge = element as unknown as BadgeElement
      const bounds = badge.getBoundingClientRect()
      const container = badge.parentElement.closest('.input-schema-section, .input-schema-loop, .input-schema-lane').getBoundingClientRect()
      return { top: bounds.top - container.top, right: container.right - bounds.right }
    }))
    for (const position of positions) {
      expect(position.top).toBeLessThan(0)
      expect(position.right).toBeGreaterThan(0)
      expect(Math.abs(position.top - positions[0].top)).toBeLessThanOrEqual(SUBPIXEL_ALIGNMENT_TOLERANCE_PX)
      expect(Math.abs(position.right - positions[0].right)).toBeLessThanOrEqual(SUBPIXEL_ALIGNMENT_TOLERANCE_PX)
    }
    await expectNoHorizontalOverflow(page)
  }
})

test('highlights selected mixup text while keeping cards neutral and repeat badges yellow', async ({ page }) => {
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles(GAME_CASES.sf6.playbackFixture)
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
  const cards = preview.locator('.input-schema-mixup').last().locator('.input-schema-lane')
  const repeatBadge = cards.first().locator('.input-schema-loop-badge')
  const accentColor = await repeatBadge.evaluate((element) => globalThis.getComputedStyle(element).color)
  const neutralBackground = await cards.first().evaluate((element) => {
    const card = element as unknown as { style: { backgroundColor: string } }
    const original = card.style.backgroundColor
    card.style.backgroundColor = 'var(--color-surface-inset)'
    const color = globalThis.getComputedStyle(element).backgroundColor
    card.style.backgroundColor = original
    return color
  })
  const cardStyles = await cards.evaluateAll((elements) => elements.map((element) => {
    const style = globalThis.getComputedStyle(element)
    return { background: style.backgroundColor, border: style.borderColor, shadow: style.boxShadow }
  }))
  expect(cardStyles[0]).toEqual(cardStyles[1])
  for (const card of await cards.all()) await expect(card).toHaveCSS('background-color', neutralBackground)
  await expect(cards.first().locator('.input-schema-lane-label')).toHaveCSS('color', accentColor)
  await expect(cards.last().locator('.input-schema-lane-label')).not.toHaveCSS('color', accentColor)

  await preview.locator(PLAYBACK_SELECTORS.branchSelectionsToggle).click()
  for (const index of [2, 3]) {
    await preview.locator('.mixup-options').nth(index).getByRole('button').last().click()
  }
  await expect(cards.first()).not.toHaveClass(/is-selected/)
  await expect(cards.first().locator('.input-schema-lane-label')).not.toHaveCSS('color', accentColor)
  await expect(cards.last().locator('.input-schema-lane-label')).toHaveCSS('color', accentColor)
  for (const card of await cards.all()) await expect(card).toHaveCSS('background-color', neutralBackground)
  await expect(repeatBadge).toHaveCSS('color', accentColor)

  await page.mouse.move(0, 0)
  const buttonStyles = await preview.locator('.mixup-options').last().getByRole('button').evaluateAll((elements) => elements.map((element) => {
    const style = globalThis.getComputedStyle(element)
    return { background: style.backgroundColor, border: style.borderColor, shadow: style.boxShadow }
  }))
  expect(buttonStyles[0]).toEqual(buttonStyles[1])

  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(preview.locator('.input-graph-mixup')).toHaveCount(0)
  await expect(preview.locator('.input-graph-item.is-highlighted').first()).toHaveAttribute('title', /Mixup/)
})

test('connects schema blocks vertically and preserves boundary wait timing', async ({ page }) => {
  test.slow()
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles(GAME_CASES.sf6.playbackFixture)
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
  const section = preview.locator('.input-schema-section').nth(1)
  await expect(preview.locator('.input-schema-section').first().locator('.input-schema-sequence-block')).toHaveCount(0)
  const groups = section.locator('.input-schema-groups')
  const connectors = groups.locator(':scope > .input-schema-connector')
  await expect(connectors).toHaveCount(3)
  await expect(connectors.first()).toHaveAttribute('aria-label', 'Wait 3 frames')
  await expect(connectors.first()).toHaveText('3F')
  await expect(section.locator('.input-graph-edge[aria-label="Wait 3 frames"]')).toHaveCount(0)
  const blockClasses = await groups.locator(':scope > *').evaluateAll((elements) => elements.map((element) => (
    element as unknown as { className: string }
  ).className))
  expect(blockClasses).toEqual([
    'input-schema-block input-schema-sequence-block',
    'input-schema-connector',
    'input-schema-block input-schema-mixup-block',
    'input-schema-connector',
    'input-schema-block input-schema-mixup-block',
    'input-schema-connector',
    'input-schema-block input-schema-sequence-block',
  ])

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const mixup of await groups.locator('.input-schema-mixup-block').all()) {
      await expect(mixup).toHaveCSS('border-top-width', '1px')
      await expectNoElementOverflow(mixup, 'Mixup boundary')
    }
    for (const connector of await connectors.all()) {
      const arrow = await connector.locator('.input-schema-arrow').boundingBox()
      expect(arrow?.height).toBeGreaterThan(arrow?.width ?? 0)
    }
    await expectNoElementOverflow(section, 'Connected schema section')
    await expectNoHorizontalOverflow(page)
  }
})

test('keeps ungrouped mixup inputs within standard viewport widths', async ({ page }) => {
  const preview = await loadBranches(page, INLINE_BRANCH_COUNT)
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(preview.locator('.input-graph-mixup')).toHaveCount(0)
  await expect(preview.locator('.input-graph-item.is-highlighted')).toHaveCount(2)
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoElementOverflow(preview.locator('.preview-graph-content > .input-graph'), 'Ungrouped graph')
    await expectNoHorizontalOverflow(page)
  }
})


test('keeps graph and compact names on hover without grouping controls', async ({ page }) => {
  const preview = await loadBranches(page, INLINE_BRANCH_COUNT)
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(preview.locator('.input-graph-display-controls')).toHaveCount(0)
  await expect(preview.locator('.input-graph-marker, .input-graph-mixup-label, .input-graph-section')).toHaveCount(0)
  await expect(preview.locator('.input-graph-item.is-highlighted').first()).toHaveAttribute('title', new RegExp(BRANCH_DESCRIPTIONS[0]))
  await expect(preview.locator('.preview-graph-content .compact-input-action')).toHaveText(['LP', 'LP'])
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.compact, exact: true }).click()
  await expect(preview.locator('.compact-inputs').first()).toHaveAttribute('title', new RegExp(BRANCH_DESCRIPTIONS[0]))
  await expect(preview.locator('.compact-inputs').first()).toHaveAttribute('title', /Section 1.*Mixup 1.*Option 1/)
})


test('preserves schema labels and bordered layout without graph display controls', async ({ page }) => {
  const preview = await loadBranches(page, INLINE_BRANCH_COUNT)
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.schema, exact: true }).click()
  const section = preview.locator('.input-schema-section')
  await expect(preview.locator('.input-graph-display-controls')).toHaveCount(0)
  await expect(section).toHaveCSS('border-top-width', '1px')
  await expect(section).toHaveAttribute('title', 'Section 1')
  await expect(preview.locator('.input-schema-title')).toHaveText('Section 1')
  await expect(preview.locator('.input-schema-mixup-title')).toBeVisible()
  await expect(preview.locator('.input-schema-lane-label').first()).toContainText(BRANCH_DESCRIPTIONS[0]!)
  await expect(preview.locator('.input-schema-lane').first()).toHaveAttribute('title', new RegExp(BRANCH_DESCRIPTIONS[0]))
  await expect(preview.locator('.input-schema-lane')).toHaveCount(3)
  await expect(preview.locator('.input-schema-loop-badge')).toHaveText('↻ ×2')
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoElementOverflow(section, 'Schema section with readable labels')
    await expectNoHorizontalOverflow(page)
    if (viewport.width === VIEWPORTS.narrowMobile.width || viewport.width === VIEWPORTS.desktop.width) {
      await section.screenshot({ path: test.info().outputPath(`schema-layout-${viewport.width}.png`) })
    }
  }
})


test('highlights complete mixup sequences across waits and wrapped connectors', async ({ page }) => {
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles({
    name: 'mixup-follow-ups.txt',
    mimeType: PLAYBACK_TEXT_MIME_TYPE,
    buffer: Buffer.from(`${GAME_CASES.sf6.configName}\nLP W5\nstartmix\noption 1\nW11 LP W33 MP W44 HP W55 LK W66 MK W77 HK W88\noption 1\nLP\nendmix\nstartmix\noption 1\nW99 LP W22 MP\noption 1\nHP\nendmix\nMP`),
  })
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  const graph = preview.locator('.preview-graph-content > .input-graph')
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expect(preview.locator('.input-graph-mixup')).toHaveCount(0)
    for (const frames of [11, 33, 44, 55, 66, 77, 88, 99, 22]) {
      const wait = graph.getByLabel(`Wait ${frames} frames`, { exact: true })
      await expect(wait).toHaveCount(1)
      await expect(wait.locator('..')).toHaveClass(/is-highlighted/)
    }
    await expect(graph.getByLabel('Wait 5 frames', { exact: true }).locator('..')).not.toHaveClass(/is-highlighted/)
    await expect(graph.locator('.input-graph-break.is-highlighted')).not.toHaveCount(0)
    await expect(graph.locator(':scope > .input-graph-highlights')).toHaveCount(1)
    await expect(graph.locator('.input-graph-highlights path')).not.toHaveCount(0)
    await expectNoElementOverflow(graph, 'Highlighted graph with boundary waits')
    await expectNoHorizontalOverflow(page)
    if (viewport.width === VIEWPORTS.narrowMobile.width || viewport.width === VIEWPORTS.mobile.width || viewport.width === VIEWPORTS.desktop.width) {
      await graph.screenshot({ path: test.info().outputPath(`mixup-highlight-${viewport.width}.png`) })
    }
    await expectContinuousGraphHighlight(graph)
  }
})


test('connects wrapped graph mixups and displays normalized branch probabilities', async ({ page }) => {
  test.slow()
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles(GAME_CASES.sf6.playbackFixture)
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.locator(PLAYBACK_SELECTORS.branchSelectionsToggle).click()
  await preview.locator('.mixup-options').first().getByRole('button').nth(2).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(preview.locator('.input-graph-mixup')).toHaveCount(0)
  await expect(preview.locator('.input-graph-item.is-highlighted[title*="Mixup 2 · Option 3 17%"]')).not.toHaveCount(0)
  await expect(preview.locator('.input-graph-item.is-highlighted[title*="Mixup 3 · Option 1 67%"]')).not.toHaveCount(0)

  const graph = preview.locator('.preview-graph-content > .input-graph')
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expect.poll(() => graph.evaluate((element) => {
      type GraphElement = {
        previousElementSibling: GraphElement | null
        querySelector: (selector: string) => GraphElement | null
        getBoundingClientRect: () => { left: number; right: number; width: number }
      }
      const host = element as unknown as {
        clientWidth: number
        scrollWidth: number
        querySelectorAll: (selector: string) => GraphElement[]
      }
      if (host.scrollWidth > host.clientWidth) return Number.POSITIVE_INFINITY

      let maxOffset = 0
      for (const rowBreak of host.querySelectorAll('.input-graph-break')) {
        const turn = rowBreak.previousElementSibling?.querySelector(':scope > .input-graph-turn')?.getBoundingClientRect()
        const path = rowBreak.querySelector('.input-graph-break-path')?.getBoundingClientRect()
        if (!turn || !path) return Number.POSITIVE_INFINITY
        maxOffset = Math.max(maxOffset, Math.abs(turn.left + turn.width / 2 - path.right))
      }
      return maxOffset
    }), { message: `${viewport.name} highlighted graph fits and connectors align` }).toBeLessThanOrEqual(CONNECTOR_ALIGNMENT_TOLERANCE_PX)
    await expect(preview.locator('.is-highlighted[title*="Mixup 2"]').getByLabel('Wait 1 frames', { exact: true })).toHaveCount(1)
    await expect(preview.locator('.is-highlighted[title*="Mixup 3"]').getByLabel('Wait 2 frames', { exact: true })).toHaveCount(6)
    await expectNoHorizontalOverflow(page)
  }
})

test('centers hold and release markers in compact, graph, and schema previews', async ({ page }) => {
  await openSf6Generator(page)
  await page.getByLabel(E2E_LABELS.eddieinputSequence).fill('[4]+[LP] W2 ]4[+]LP[ 6+MP')
  await page.getByLabel(E2E_LABELS.eddieinputSequence).blur()
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const mode of [PREVIEW_MODE_LABELS.compact, PREVIEW_MODE_LABELS.graph, PREVIEW_MODE_LABELS.schema]) {
      await preview.getByRole('button', { name: mode, exact: true }).click()
      await expect(preview.locator('.input-marker')).not.toHaveCount(0)
      const offsets = await preview.locator('.input-marker').evaluateAll((elements) => elements.map((element) => {
        type ChipElement = { getBoundingClientRect: () => { top: number; height: number }; parentElement: ChipElement }
        const marker = element as unknown as ChipElement
        const markerBox = marker.getBoundingClientRect()
        const chipBox = marker.parentElement.getBoundingClientRect()
        return Math.abs(markerBox.top + markerBox.height / 2 - chipBox.top - chipBox.height / 2)
      }))
      for (const offset of offsets) expect(offset).toBeLessThanOrEqual(SUBPIXEL_ALIGNMENT_TOLERANCE_PX)
      await expectNoHorizontalOverflow(page)
    }
  }
})

test('ends nodes on button releases and keeps neutral and direction releases within motions', async ({ page }) => {
  await openSf6Generator(page)
  await page.getByLabel(E2E_LABELS.eddieinputSequence).fill('6 ]LP[ 5 [4] ]4[ 6+HP [5]+MP ]5[+HK')
  await page.getByLabel(E2E_LABELS.eddieinputSequence).blur()
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()

  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const mode of [PREVIEW_MODE_LABELS.graph, PREVIEW_MODE_LABELS.schema]) {
      await preview.getByRole('button', { name: mode, exact: true }).click()
      const nodes = preview.locator('.input-graph-group')
      await expect(nodes).toHaveCount(4)
      await expect(nodes.nth(0).getByLabel('Release LP', { exact: true })).toHaveCount(1)
      await expect(nodes.nth(0).getByLabel('Neutral', { exact: true })).toHaveCount(0)
      await expect(nodes.nth(1).getByLabel('Hold Back', { exact: true })).toHaveCount(1)
      await expect(nodes.nth(1).getByLabel('Release Back', { exact: true })).toHaveCount(1)
      await expect(nodes.nth(1).locator('.compact-input-action')).toHaveText(['HP'])
      for (const index of [1, 2, 3]) {
        const neutral = nodes.nth(index).getByLabel('Neutral', { exact: true })
        await expect(neutral).toHaveCount(1)
        await expect(neutral.locator('.input-marker')).toHaveCount(0)
      }
      await expectNoHorizontalOverflow(page)
    }
  }
})

test('retains section context on hover while hiding section names and boxes', async ({ page }) => {
  await openSf6Generator(page)
  await page.locator(PLAYBACK_SELECTORS.upload).setInputFiles({
    name: 'section-connections.txt',
    mimeType: PLAYBACK_TEXT_MIME_TYPE,
    buffer: Buffer.from(`${GAME_CASES.sf6.configName}\nLP\nloop 2\n2 3 6+HP\nendloop\nMP`),
  })
  const preview = page.locator(PLAYBACK_SELECTORS.preview)
  await preview.locator(PLAYBACK_SELECTORS.toggle).click()
  await preview.getByRole('button', { name: PREVIEW_MODE_LABELS.graph, exact: true }).click()
  await expect(preview.locator('.input-graph-marker, .input-graph-section')).toHaveCount(0)
  const items = preview.locator('[data-input-graph-item]')
  for (const title of ['Section 1', 'Section 2 · 1/2', 'Section 2 · 2/2', 'Section 3']) {
    await expect(items.and(preview.locator(`[title*="${title}"]`))).not.toHaveCount(0)
  }
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    await expectNoHorizontalOverflow(page)
  }
})
