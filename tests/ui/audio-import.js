async (page) => {
  const state = page._follow,
    customer = page.getByRole("dialog", {
      name: "示例客户的客户详情",
      exact: true,
    }),
    dialog = page.getByRole("dialog", {
      name: "导入录音记录",
      exact: true,
    });
  const wav = (seconds) => {
    const rate = 8000,
      frames = Math.round(seconds * rate),
      buffer = Buffer.alloc(44 + frames * 2);
    buffer.write("RIFF", 0, "ascii");
    buffer.writeUInt32LE(36 + frames * 2, 4);
    buffer.write("WAVEfmt ", 8, "ascii");
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(rate, 24);
    buffer.writeUInt32LE(rate * 2, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write("data", 36, "ascii");
    buffer.writeUInt32LE(frames * 2, 40);
    for (let i = 0; i < frames; i++)
      buffer.writeInt16LE(
        Math.round(Math.sin((i / rate) * Math.PI * 2 * 220) * 1600),
        44 + i * 2,
      );
    return buffer;
  };
  let audioAttempts = [],
    completedSegments = new Set(),
    summaryRequest = null,
    retry = true;
  await page.route("**/api/audio-transcribe", async (route) => {
    const body = route.request().postDataJSON();
    audioAttempts.push({
      segment: body.segmentIndex,
      count: body.segmentCount,
      bytes: Buffer.byteLength(body.audio, "base64"),
    });
    if (retry && body.segmentIndex === 2)
      return route.fulfill({
        status: 503,
        json: { message: "测试转录失败，请重试。" },
      });
    completedSegments.add(body.segmentIndex);
    const text =
      body.segmentIndex === 1
        ? "客户说手机号13800000000，生日1990年1月2日，住在深圳市福田区。现有医疗保障不够。"
        : body.segmentIndex === 2
          ? "我回应会整理两版方案。"
          : "双方约定周五下午确认。";
    return route.fulfill({ json: { text, durationMs: 60000 } });
  });
  await page.route("**/api/followup-ai", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { configured: true } });
    summaryRequest = route.request().postDataJSON();
    return route.fulfill({
      json: {
        summary: "双方讨论现有医疗保障，并约定整理两版方案后于周五确认。",
        profile: {
          phoneNumber: "13800000000",
          birthday: "1990-01-02",
          address: "深圳市福田区",
        },
      },
    });
  });
  state.contacts[0].phoneNumber = "13900000000";
  await page.reload();
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  await customer.getByRole("tab", { name: "跟进", exact: true }).click();
  await customer.getByRole("button", { name: "导入录音", exact: true }).click();
  await dialog.waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  const mobileUpload = dialog.getByRole("button", {
    name: "选择录音或录屏",
    exact: true,
  });
  await mobileUpload.waitFor();
  const mobileUploadBox = await mobileUpload.boundingBox();
  const audioSources = await dialog.locator(".audio-sources").evaluate((el) => ({
    overflowY: getComputedStyle(el).overflowY,
    clientHeight: el.clientHeight,
    scrollHeight: el.scrollHeight,
  }));
  if (
    !mobileUploadBox ||
    mobileUploadBox.y < 0 ||
    mobileUploadBox.y + mobileUploadBox.height > 812 ||
    mobileUploadBox.height < 44
  )
    throw Error("mobile audio upload action is not initially reachable");
  if (
    audioSources.overflowY !== "visible" ||
    audioSources.scrollHeight > audioSources.clientHeight + 1
  )
    throw Error("mobile audio upload uses a nested scroll area");
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-upload-mobile-empty.png",
  });
  await page.setViewportSize({ width: 1304, height: 880 });
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "2026-11-20-电话录音.wav",
    mimeType: "audio/wav",
    buffer: wav(125),
  });
  await dialog
    .getByRole("alert")
    .filter({ hasText: "测试转录失败" })
    .waitFor({ timeout: 30000 });
  if (
    !(await dialog.getByLabel("录音原文", { exact: true }).inputValue()).includes(
      "现有医疗保障不够",
    )
  )
    throw Error("completed audio segment was lost after a later failure");
  await page.setViewportSize({ width: 375, height: 812 });
  const replaceAudio = dialog.getByRole("button", {
    name: "更换录音或录屏",
    exact: true,
  });
  await replaceAudio.waitFor();
  const replaceAudioBox = await replaceAudio.boundingBox();
  if (
    !replaceAudioBox ||
    replaceAudioBox.y < 0 ||
    replaceAudioBox.y + replaceAudioBox.height > 812
  )
    throw Error("mobile audio replacement action was pushed out of view");
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-upload-mobile-file.png",
  });
  await page.setViewportSize({ width: 1304, height: 880 });
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-retry-desktop.png",
  });
  retry = false;
  await dialog.getByRole("button", { name: "重试第 2 段" }).click();
  const transcript = dialog.getByLabel("录音原文", { exact: true });
  await transcript.waitFor({ timeout: 30000 });
  await page.waitForFunction(
    () =>
      document
        .querySelector('textarea[aria-label="录音原文"]')
        ?.value.includes("双方约定周五下午确认"),
    null,
    { timeout: 30000 },
  );
  if (
    (await dialog.getByLabel("录音日期", { exact: true }).inputValue()) !==
    "2026-11-20"
  )
    throw Error("recording filename date was not applied");
  if (
    completedSegments.size !== 3 ||
    !audioAttempts.some((item) => item.segment === 3 && item.count === 3)
  )
    throw Error("long recording did not split into three segments");
  if (audioAttempts.some((item) => item.bytes > 8 * 1024 * 1024))
    throw Error("audio segment exceeded provider limit");
  await dialog.getByRole("button", { name: "标记原文已核对" }).click();
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-review-desktop.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-review-mobile.png",
  });
  {
    const dialogBox = await dialog.boundingBox();
    const footerButtons = await dialog
      .locator(".followup-import-footer button")
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => button.getBoundingClientRect().width > 0)
          .map((button) => ({
            text: button.textContent.trim(),
            w: button.getBoundingClientRect().width,
            h: button.getBoundingClientRect().height,
          })),
      );
    if (!dialogBox || footerButtons.length < 2)
      throw Error("audio import footer lost its actions");
    if (footerButtons.some((button) => button.h < 44))
      throw Error("audio footer buttons below 44px: " + JSON.stringify(footerButtons));
    const totalWidth = footerButtons.reduce((sum, button) => sum + button.w, 0);
    if (totalWidth < dialogBox.width * 0.8)
      throw Error("audio footer buttons are not stretched: " + JSON.stringify(footerButtons));
  }
  await page.setViewportSize({ width: 1304, height: 880 });
  await dialog.getByRole("button", { name: "生成每日梗概" }).click();
  const summary = dialog.getByLabel("2026-11-20每日梗概");
  await summary.waitFor({ timeout: 30000 });
  if (
    summaryRequest?.mode !== "audio-followup" ||
    !String(summaryRequest?.text || "").includes("13800000000") ||
    summaryRequest?.date !== "2026-11-20"
  )
    throw Error("audio organization did not receive the exact transcript");
  const phoneChoice = dialog.getByLabel("写入手机号");
  if (await phoneChoice.isChecked())
    throw Error("conflicting existing phone was selected by default");
  await dialog.getByText("现有：13900000000", { exact: true }).waitFor();
  if (!(await dialog.getByLabel("写入生日").isChecked()))
    throw Error("empty birthday was not selected");
  if (!(await dialog.getByLabel("写入地址").isChecked()))
    throw Error("empty address was not selected");
  await phoneChoice.check();
  if (
    (await dialog.getByLabel("录音中的手机号").inputValue()) !== "13800000000"
  )
    throw Error("extracted phone was not editable");
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-summary-desktop.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-summary-mobile.png",
  });
  const saveBox = await dialog
    .getByRole("button", { name: "保存资料和梗概" })
    .boundingBox();
  if (!saveBox || saveBox.y + saveBox.height > 844)
    throw Error("audio save action is not reachable on mobile");
  state.profileFail = true;
  await dialog.getByRole("button", { name: "保存资料和梗概" }).click();
  await dialog
    .getByRole("alert")
    .filter({ hasText: "客户资料已在另一页面修改" })
    .waitFor();
  if (!(await summary.inputValue()).includes("医疗保障"))
    throw Error("summary draft was lost on save failure");
  if (state.contacts[0].phoneNumber !== "13900000000")
    throw Error("failed profile save changed the existing phone");
  state.profileFail = false;
  state.fail = true;
  await dialog.getByRole("button", { name: "保存资料和梗概" }).click();
  await dialog
    .getByRole("alert")
    .filter({ hasText: "客户资料已保存；测试保存失败" })
    .waitFor();
  state.fail = false;
  await dialog.getByRole("button", { name: "保存 1 天梗概" }).click();
  await dialog.waitFor({ state: "hidden" });
  if (
    state.contacts[0].phoneNumber !== "13800000000" ||
    state.contacts[0].birthday !== "1990-01-02" ||
    state.contacts[0].address !== "深圳市福田区"
  )
    throw Error("separated audio basics were not saved to the customer profile");
  const record = state.contacts[0].progressHistory.find(
    (item) => item.chat?.source === "audio",
  );
  if (
    !record ||
    record.channel !== "phone" ||
    record.chat.messages[0].speaker !== "unknown" ||
    !record.chat.transcript.includes("周五下午确认")
  )
    throw Error("audio follow-up was not archived with neutral source");
  if (JSON.stringify(record).includes("data:audio"))
    throw Error("audio bytes were stored in the follow-up");
  await customer.getByRole("button", { name: "查看录音原文" }).click();
  const original = page.getByRole("dialog", {
    name: "录音原文",
    exact: true,
  });
  await original.getByText("未区分说话人", { exact: true }).waitFor();
  if (await original.getByText("原文待核对", { exact: true }).count())
    throw Error("reviewed audio still shows an unverified transcript badge");
  await original.getByText(/双方约定周五下午确认/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/audio-original-mobile.png",
  });
  await page.keyboard.press("Escape");
  return {
    upload: true,
    segmentCount: completedSegments.size,
    retryWithoutRedo: true,
    neutralSummary: true,
    separatedProfile: true,
    profileRetry: true,
    saveFailureRetained: true,
    archivedTextOnly: true,
    mobile: true,
  };
};
