import {
  clickButton, clickRow, expect, header, injectAgain, listsShowing, ORIGIN, rowCentre, rows, session, test,
} from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto(`${ORIGIN}/`);
});

test('input: ":jo" lists 😂 first and Enter inserts it', async ({ page }) => {
  await page.locator('#inp').pressSequentially('lol :jo');
  await expect.poll(() => rows(page)).toEqual(expect.arrayContaining(['😂 :joy:']));
  expect((await rows(page))?.[0]).toBe('😂 :joy:');
  await page.keyboard.press('Enter');
  await expect(page.locator('#inp')).toHaveValue('lol 😂');
  expect(await rows(page)).toBeNull();
  const ms = await page.evaluate(() => (window as unknown as { firstPopupMs: number }).firstPopupMs);
  console.log(`first popup: ${ms.toFixed(1)} ms from keystroke (worker builds its index on this query)`);
});

test('chat textarea: Enter picks the emoji instead of sending', async ({ page }) => {
  const chat = page.locator('#chat');
  await chat.pressSequentially('hi :fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Enter');
  await expect(chat).toHaveValue('hi 🔥');
  await expect(page.locator('#sent')).toHaveText('');
  await page.keyboard.press('Enter');
  await expect(page.locator('#sent')).toHaveText('hi 🔥|');
});

test('contenteditable: Tab inserts, and undo brings the text back', async ({ page }) => {
  const ce = page.locator('#ce');
  await ce.click();
  await page.keyboard.type('ok :+1');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('👍 :+1:');
  await page.keyboard.press('Tab');
  await expect(ce).toHaveText('ok 👍');
  await expect(ce).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(ce).toHaveText('ok :+1');
});

test('arrows move the selection; ArrowUp wraps to the last row', async ({ page }) => {
  const inp = page.locator('#inp');
  await inp.pressSequentially(':heart');
  await expect.poll(() => rows(page)).not.toBeNull();
  const list = (await rows(page)) ?? [];
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(inp).toHaveValue(list[1]?.split(' ')[0] ?? '?');
  await inp.pressSequentially(' :heart');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(inp).toHaveValue(`${list[1]?.split(' ')[0]} ${list.at(-1)?.split(' ')[0]}`);
});

test('clicking a row picks it and keeps focus in the field', async ({ page }) => {
  const inp = page.locator('#inp');
  await inp.pressSequentially('gm :sun');
  await expect.poll(() => rows(page)).not.toBeNull();
  const second = (await rows(page))?.[1]?.split(' ')[0];
  await clickRow(page, 1);
  await expect(inp).toHaveValue(`gm ${second}`);
  await expect(inp).toBeFocused();
  expect(await rows(page)).toBeNull();
});

test('Escape closes the list without reaching the page', async ({ page }) => {
  const inp = page.locator('#inp');
  await inp.pressSequentially(':smi');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Escape');
  expect(await rows(page)).toBeNull();
  await expect(inp).toHaveValue(':smi');
  expect(await page.evaluate(() => (window as unknown as { escapes: number }).escapes)).toBe(0);
});

test('a controlled (React-style) input sees the change through its input event', async ({ page }) => {
  await page.locator('#ctl').pressSequentially(':joy');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ctl')).toHaveValue('😂');
  expect(await page.evaluate(() => (window as unknown as { ctlState: string }).ctlState)).toBe('😂');
});

test('no list for URLs, times, word:colons, password or one-time-code fields', async ({ page }) => {
  for (const [sel, text] of [['#inp', 'see http://joy at 10:30 note:joy'], ['#pw', ':joy'], ['#otp', ':joy']] as const) {
    await page.locator(sel).pressSequentially(text);
    await page.waitForTimeout(300); // time for the worker to answer anything it was (wrongly) asked
    expect(await rows(page), sel).toBeNull(); // checked before focus moves on (moving focus closes the list)
  }
});

test('works inside a srcdoc iframe', async ({ page }) => {
  await page.goto(`${ORIGIN}/frame`);
  const t = page.frameLocator('#f').locator('#t');
  await t.pressSequentially('yay :tada');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🎉 :tada:');
  await page.keyboard.press('Enter');
  await expect(t).toHaveValue('yay 🎉');
});

/** Sends input events (and an optional key) to #inp in one JS task, so they all land before any answer. */
async function burst(page: import('@playwright/test').Page, values: string[], key?: string): Promise<void> {
  await page.evaluate(
    ([vals, k]) => {
      const inp = document.querySelector<HTMLInputElement>('#inp')!;
      inp.focus();
      for (const v of vals) {
        inp.value = v;
        inp.setSelectionRange(v.length, v.length);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (k) inp.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    },
    [values, key] as const,
  );
  await page.waitForTimeout(300); // long enough for any late answer to land
}

test('a late answer for a token that is gone shows nothing', async ({ page }) => {
  await burst(page, [':jo', '']);
  expect(await rows(page)).toBeNull();
});

test('Escape before the list arrives cancels it', async ({ page }) => {
  await burst(page, [':jo'], 'Escape');
  expect(await rows(page)).toBeNull();
});

test('the list follows the latest keystroke', async ({ page }) => {
  await burst(page, [':jo', ':joy_c']);
  expect((await rows(page))?.[0]).toBe('😹 :joy_cat:');
});

test('IME: starting a composition closes the list, so Enter/Tab stay with the IME', async ({ page }) => {
  await page.locator('#inp').pressSequentially(':jo');
  await expect.poll(() => rows(page)).not.toBeNull();
  const cdp = await session(page);
  // A romaji IME shows the latin letter while composing: ":joy" is still a token, yet no list until it commits.
  await cdp.send('Input.imeSetComposition', { text: 'y', selectionStart: 1, selectionEnd: 1 });
  await page.waitForTimeout(200);
  expect(await rows(page)).toBeNull();
  await cdp.send('Input.insertText', { text: 'y' });
  await expect(page.locator('#inp')).toHaveValue(':joy');
});

test('IME: a ":smile" committed by an IME opens the list', async ({ page }) => {
  await page.locator('#inp').focus();
  const cdp = await session(page);
  await cdp.send('Input.imeSetComposition', { text: ':smile', selectionStart: 6, selectionEnd: 6 });
  await page.waitForTimeout(200);
  expect(await rows(page)).toBeNull(); // nothing while composing
  await cdp.send('Input.insertText', { text: ':smile' });
  await expect.poll(async () => (await rows(page))?.[0]).toBe('😄 :smile:');
});

test('open shadow root: input and contenteditable both work', async ({ page }) => {
  await page.goto(`${ORIGIN}/shadow`);
  await page.locator('#si').pressSequentially('yo :fire');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
  await page.keyboard.press('Enter');
  await expect(page.locator('#si')).toHaveValue('yo 🔥');
  await page.locator('#sce').click();
  await page.keyboard.type('gg :tada');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🎉 :tada:');
  await page.keyboard.press('Tab');
  await expect(page.locator('#sce')).toHaveText('gg 🎉');
});

for (const where of ['tiny', 'off', 'ht'] as const) {
  test(`hidden key-catcher (${where}): no list, and Enter reaches the page`, async ({ page }) => {
    await page.goto(`${ORIGIN}/hidden`);
    const frame = where === 'ht' ? page.mainFrame() : await (await page.locator(`#${where}`).elementHandle())!.contentFrame();
    const target = where === 'ht' ? '#ht' : where === 'tiny' ? 'body' : '#t';
    await frame!.locator(target).focus();
    await page.keyboard.type('ok :smi');
    await page.waitForTimeout(300);
    expect(await rows(page)).toBeNull();
    await page.keyboard.press('Enter');
    expect(await frame!.evaluate(() => (window as unknown as { enters: number }).enters)).toBe(1);
  });
}

test('keys are not stolen once the field has scrolled off screen', async ({ page }) => {
  await page.addStyleTag({ content: 'body { min-height: 5000px }' });
  await page.locator('#inp').pressSequentially(':jo');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.evaluate(() => window.scrollTo(0, 3000));
  await page.keyboard.press('Enter');
  await expect(page.locator('#inp')).toHaveValue(':jo');
  expect(await rows(page)).toBeNull();
});

test('a list that opens under a still mouse pointer keeps its first row selected', async ({ page }) => {
  // Learn where the 2nd row appears, then clear the box (which ends the word) and park the pointer there.
  await page.locator('#inp').focus();
  await page.keyboard.type(':jo');
  await expect.poll(() => rows(page)).not.toBeNull();
  const { x, y } = await rowCentre(page, 1);
  await page.locator('#inp').fill('');
  await expect.poll(() => rows(page)).toBeNull();
  await page.mouse.move(x, y);
  await page.keyboard.type(':jo');
  await expect.poll(() => rows(page)).not.toBeNull();
  // What Chrome sends when content changes under a still pointer (seen on CKEditor's demo): a move with no movement.
  await page.mouse.move(x, y);
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  await expect(page.locator('#inp')).toHaveValue('😂');
});

test('code editors never get the list, and Enter stays theirs', async ({ page }) => {
  await page.locator('#code').click();
  await page.keyboard.type('a ? b :joy');
  await page.waitForTimeout(300);
  expect(await rows(page)).toBeNull();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.locator('#code').innerText()).toContain('\n');
});

test('model-driven editor (CKEditor 5 style) takes the emoji through beforeinput', async ({ page }) => {
  await page.locator('#model').click();
  await page.keyboard.type('nice :fire');
  await expect(page.locator('#model')).toHaveText('nice :fire');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
  await page.keyboard.press('Enter');
  await expect(page.locator('#model')).toHaveText('nice 🔥');
});

test('Enter is not swallowed when the token has vanished from the caret', async ({ page }) => {
  const chat = page.locator('#chat');
  await chat.pressSequentially('hi :fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  // The page selects text and Enter arrives in the same task, before any re-check could close the list.
  await chat.evaluate((el: HTMLTextAreaElement) => {
    el.setSelectionRange(0, 2);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await expect(page.locator('#sent')).toHaveText('hi :fir|');
});

test('an editor that inserts on beforeinput without cancelling gets one emoji, not two', async ({ page }) => {
  await page.locator('#sloppy').click();
  await page.keyboard.type('wow :fire');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
  await page.keyboard.press('Enter');
  await expect(page.locator('#sloppy')).toHaveText('wow 🔥');
});

for (const id of ['kd', 'late'] as const) {
  test(`backspacing the token in an editor that fires no input event closes the list (${id})`, async ({ page }) => {
    await page.locator(`#${id}`).click();
    await page.keyboard.type('so :fir');
    await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
    await page.keyboard.press('Backspace');
    await expect(page.locator(`#${id}`)).toHaveText('so :fi');
    await expect.poll(() => rows(page)).not.toBeNull(); // ":fi" still has matches
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect(page.locator(`#${id}`)).toHaveText('so :');
    await expect.poll(() => rows(page)).toBeNull();
    await page.keyboard.press('Enter'); // and Enter is the editor's again
    await expect.poll(() => page.locator(`#${id}`).innerText()).toContain('\n');
  });
}

test('backspacing the token in a shadow-DOM input the page edits itself closes the list', async ({ page }) => {
  await page.goto(`${ORIGIN}/shadow`);
  await page.locator('#sbk').pressSequentially('so :fir');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
  await expect(page.locator('#sbk')).toHaveValue('so :');
  await expect.poll(() => rows(page)).toBeNull();
});

test('the header names the query, and × closes the list with focus kept in the field', async ({ page }) => {
  const inp = page.locator('#inp');
  await inp.pressSequentially('hey :fir');
  await expect.poll(() => header(page)).toBe('Emoji matching :fir ×');
  await clickButton(page, 'Close (Esc)');
  await expect.poll(() => rows(page)).toBeNull();
  await expect(inp).toBeFocused();
  await expect(inp).toHaveValue('hey :fir');
});

for (const how of ['×', 'Esc'] as const) {
  test(`after ${how}, the rest of that word gets no list; the next word does`, async ({ page }) => {
    const inp = page.locator('#inp');
    await inp.pressSequentially(':fir');
    await expect.poll(() => rows(page)).not.toBeNull();
    if (how === '×') await clickButton(page, 'Close (Esc)');
    else await page.keyboard.press('Escape');
    await page.keyboard.type('e');
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(300);
    expect(await rows(page)).toBeNull();
    await page.keyboard.type(' :fire');
    await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
  });
}

test('the list goes when a chat box is swapped for a new one on Send (beside the box)', async ({ page }) => {
  await page.locator('#swap').pressSequentially('yo :fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.locator('#send').click();
  await expect.poll(() => rows(page)).toBeNull();
});

test('the list goes when the page swaps the box by itself (no user event: Chrome fires focusout)', async ({ page }) => {
  await page.locator('#swap').pressSequentially('yo :fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.evaluate(() => {
    const fresh = document.createElement('input');
    fresh.id = 'swap';
    document.getElementById('swapbox')!.replaceChildren(fresh);
  });
  await expect.poll(() => rows(page)).toBeNull();
});

test('a hushed word ends when the page clears the box by itself (no input event), so the next word gets a list', async ({ page }) => {
  await page.locator('#kd').click();
  await page.keyboard.type(':fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Escape');
  await page.locator('#kd').evaluate((el) => (el.textContent = '')); // like Lexical after sending
  await page.locator('#kd').click();
  await page.keyboard.type(':fire');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
});

test('a page that gets the script twice (manifest + re-inject) shows one list and puts in one emoji', async ({ context, page }) => {
  await injectAgain(context, page);
  await page.locator('#chat').pressSequentially('hi :fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  expect(await listsShowing(page)).toBe(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('#chat')).toHaveValue('hi 🔥');
  await expect(page.locator('#sent')).toHaveText('');
});

test('a copy injected into a skipped site stays out', async ({ context, page }) => {
  await page.goto('https://web.whatsapp.com/');
  await injectAgain(context, page);
  await page.locator('#inp').pressSequentially(':fir');
  await page.waitForTimeout(300);
  expect(await rows(page)).toBeNull();
});
