async (page) => {
  const customer = page.getByRole("dialog", {
    name: "示例客户的客户详情",
    exact: true,
  });
  let calls = 0;
  await page.route("**/api/chat-vision", async (route) => {
    calls++;
    if (!route.request().postDataJSON().images?.length)
      throw Error("pasted image was not included");
    return route.fulfill({
      json: {
        messages: [
          {
            text: "客户询问家庭医疗保障",
            speaker: "customer",
            date: "2026-11-26",
            time: "10:30",
            reviewRequired: false,
            image: 0,
            box: [80, 120, 780, 280],
          },
        ],
      },
    });
  });
  await customer.getByRole("tab", { name: "跟进", exact: true }).click();
  await customer.getByRole("button", { name: "导入聊天", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "导入聊天记录",
    exact: true,
  });
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 780;
    canvas.height = 420;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ededed";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#ffffff";
    context.fillRect(54, 120, 520, 86);
    context.fillStyle = "#171717";
    context.font = "34px PingFang SC, sans-serif";
    context.fillText("客户询问家庭医疗保障", 72, 175);
    return canvas.toDataURL("image/png");
  });
  await page.evaluate(
    ({ dataUrl }) => {
      const dialog = document.querySelector(
        'dialog[aria-label="导入聊天记录"]',
      ),
        bytes = Uint8Array.from(
          atob(dataUrl.split(",")[1]),
          (value) => value.charCodeAt(0),
        ),
        transfer = new DataTransfer();
      if (!dialog) throw Error("chat import dialog missing");
      transfer.items.add(
        new File([bytes], "pasted-chat.png", { type: "image/png" }),
      );
      dialog.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: transfer,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    { dataUrl },
  );
  await dialog.getByText("pasted-chat.png", { exact: true }).waitFor();
  await dialog
    .getByRole("button", { name: "编辑消息：客户询问家庭医疗保障" })
    .waitFor();
  if (calls !== 1) throw Error("pasted screenshot was recognized more than once");
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog
    .getByRole("button", { name: "编辑消息：客户询问家庭医疗保障" })
    .scrollIntoViewIfNeeded();
  if (!(await dialog.isVisible())) throw Error("paste flow broke mobile dialog");
  return { pastedScreenshot: true, uploadClickRequired: false, mobile: true };
};
