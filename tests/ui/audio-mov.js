async (page) => {
  const customer = page.getByRole("dialog", {
      name: "示例客户的客户详情",
      exact: true,
    }),
    dialog = page.getByRole("dialog", {
      name: "导入录音记录",
      exact: true,
    }),
    mov = Buffer.from(
      "AAAAFGZ0eXBxdCAgAAACAHF0ICAAAAWqbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAlB0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAHIbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQAB//wAAAAAALWhkbHIAAAAAbWhscnZpZGUAAAAAAAAAAAAAAAAMVmlkZW9IYW5kbGVyAAABc21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACxoZGxyAAAAAGRobHJ1cmwgAAAAAAAAAAAAAAAAC0RhdGFIYW5kbGVyAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABB3N0YmwAAACjc3RzZAAAAAAAAAABAAAAk2F2YzEAAAAAAAAAAQAAAABGRk1QAAACAAAAAgAAEAAQAEgAAABIAAAAAAAAAAEVTGF2YzYyLjI4LjEwMSBsaWJ4MjY0AAAAAAAAAAAAAAAY//8AAAAtYXZjQwFCwAr/4QAVZ0LACtp7ARAAAAMAEAAAAwAg8SJqAQAFaM4CXIAAAAAQcGFzcAAAAAEAAAABAAAAGHN0dHMAAAAAAAAAAQAAAAEAAEAAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAABAAAAAQAAABRzdHN6AAAAAAAAAmUAAAABAAAAFHN0Y28AAAAAAAAAAQAABzMAAALFdHJhawAAAFx0a2hkAAAAAwAAAAAAAAAAAAAAAgAAAAAAAAH0AAAAAAAAAAAAAAABAQAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAJGVkdHMAAAAcZWxzdAAAAAAAAAABAAAB9AAABAAAAQAAAAACPW1kaWEAAAAgbWRoZAAAAAAAAAAAAAAAAAAAH0AAABOgf/8AAAAAAC1oZGxyAAAAAG1obHJzb3VuAAAAAAAAAAAAAAAADFNvdW5kSGFuZGxlcgAAAehtaW5mAAAAEHNtaGQAAAAAAAAAAAAAACxoZGxyAAAAAGRobHJ1cmwgAAAAAAAAAAAAAAAAC0RhdGFIYW5kbGVyAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAABgHN0YmwAAAC6c3RzZAAAAAAAAAABAAAAqm1wNGEAAAAAAAAAAQABAAAAAAAAAAEAEP/+AAAfQAAAAAAEAAAAAAAAAAAAAAAAAgAAAF53YXZlAAAADGZybWFtcDRhAAAADG1wNGEAAAAAAAAANmVzZHMAAAAAA4CAgCUAAgAEgICAF0AVAAAAAABHQgAAR0IFgICABRWIVuUABoCAgAECAAAACAAAAAAAAAAYY2hhbgAAAAAAZAABAAAAAAAAAAAAAAAgc3R0cwAAAAAAAAACAAAABAAABAAAAAABAAADoAAAAChzdHNjAAAAAAAAAAIAAAABAAAAAQAAAAEAAAACAAAABAAAAAEAAAAoc3RzegAAAAAAAAAAAAAABQAAAWUAAAEzAAAA/AAAAREAAADzAAAAGHN0Y28AAAAAAAAAAgAABc4AAAmYAAAAGnNncGQBAAAAcm9sbAAAAAIAAAAB//8AAAAcc2JncAAAAAByb2xsAAAAAQAAAAUAAAABAAAAIXVkdGEAAAAZqXN3cgANVcRMYXZmNjIuMTIuMTAxAAAACHdpZGUAAAgFbWRhdN4CAExhdmM2Mi4yOC4xMDEAAjSnWunI5qr9Zfb9P14XKq9pJHJESRcDMWYcxZhzFmH1r131r13176j3V2r3V2r3V2r+2/a/rv2v8b+rTVM01bNNWzFp5mKeaapnMWadja12NzbFp5mKnbKxHL2YeLuqfsUyjjrdmdx9H419+U2uDVumqdsr3HrXberdF2rXcqxuOsNyynXspx2NsVxsVxsVxsVZrVZrUa/Rr8+vz6qUqlKpSqUrlL8pVKVSlUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSUSU4KcFOHMsssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssssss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",
      "base64",
    );
  let request = null;
  await page.route("**/api/audio-transcribe", async (route) => {
    request = route.request().postDataJSON();
    return route.fulfill({
      json: { text: "客户确认下周三见面。", durationMs: 1000 },
    });
  });
  if (!(await customer.isVisible().catch(() => false)))
    await page
      .getByRole("heading", { name: "示例客户", exact: true })
      .first()
      .click();
  await customer.getByRole("tab", { name: "跟进", exact: true }).click();
  await customer.getByRole("button", { name: "导入录音", exact: true }).click();
  await dialog.waitFor();
  const input = dialog.locator('input[type="file"]');
  if (!(await input.getAttribute("accept"))?.includes(".mov"))
    throw Error("MOV is missing from the file picker");
  await input.setInputFiles({
    name: "腾讯会议 2026-12-05 10.00.00.mov",
    mimeType: "video/quicktime",
    buffer: mov,
  });
  await page.waitForFunction(
    () =>
      document
        .querySelector('textarea[aria-label="录音原文"]')
        ?.value.includes("客户确认下周三见面"),
    null,
    { timeout: 30000 },
  );
  if (
    (await dialog.getByLabel("录音日期", { exact: true }).inputValue()) !==
    "2026-12-05"
  )
    throw Error("MOV filename date was not applied");
  if (request?.segmentIndex !== 1 || !request?.audio)
    throw Error("MOV audio was not converted into a WAV segment");
  const wav = Buffer.from(request.audio.replace(/^data:audio\/wav;base64,/, ""), "base64");
  if (
    wav.toString("ascii", 0, 4) !== "RIFF" ||
    wav.readUInt16LE(22) !== 1 ||
    wav.readUInt32LE(24) !== 16000 ||
    wav.readUInt32LE(40) < 14000 ||
    wav.readUInt32LE(40) > 18000
  )
    throw Error("MOV video was not reduced to mono 16 kHz audio");
  if (!(await dialog.locator(".audio-source-meta").innerText()).includes("0:01"))
    throw Error("MOV audio duration was not read from its audio track");
  const playback = await dialog.locator("audio").evaluate(async (audio) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return {
      duration: audio.duration,
      error: audio.error?.code || null,
      source: audio.currentSrc,
    };
  });
  if (!(playback.duration > 0) || playback.error || !playback.source.startsWith("blob:"))
    throw Error("MOV audio cannot be previewed locally");
  await dialog.getByRole("button", { name: "取消" }).click();
  await dialog.getByRole("button", { name: "放弃" }).click();
  await dialog.waitFor({ state: "hidden" });
  request = null;
  await customer.getByRole("button", { name: "导入录音", exact: true }).click();
  await dialog.waitFor();
  const mp4Input = dialog.locator('input[type="file"]');
  if (!(await mp4Input.getAttribute("accept"))?.includes(".mp4"))
    throw Error("MP4 is missing from the file picker");
  await mp4Input.setInputFiles({
    name: "腾讯会议 2026-12-06 10.00.00.mp4",
    mimeType: "video/mp4",
    buffer: mov,
  });
  await page.waitForFunction(
    () =>
      document
        .querySelector('textarea[aria-label="录音原文"]')
        ?.value.includes("客户确认下周三见面"),
    null,
    { timeout: 30000 },
  );
  if (
    (await dialog.getByLabel("录音日期", { exact: true }).inputValue()) !==
    "2026-12-06"
  )
    throw Error("MP4 filename date was not applied");
  if (request?.segmentIndex !== 1 || !request?.audio)
    throw Error("MP4 audio was not converted into a WAV segment");
  const mp4Wav = Buffer.from(
    request.audio.replace(/^data:audio\/wav;base64,/, ""),
    "base64",
  );
  if (
    mp4Wav.toString("ascii", 0, 4) !== "RIFF" ||
    mp4Wav.readUInt16LE(22) !== 1 ||
    mp4Wav.readUInt32LE(24) !== 16000
  )
    throw Error("MP4 video was not reduced to mono 16 kHz audio");
  await dialog.getByRole("button", { name: "取消" }).click();
  await dialog.getByRole("button", { name: "放弃" }).click();
  await dialog.waitFor({ state: "hidden" });
  return { movAccepted: true, mp4Accepted: true, dateFromName: true, wavSegment: true, playable: true };
};
