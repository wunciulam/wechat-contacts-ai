import { aiStatus } from "../server/aiProvider.js";
import { testAiConnection } from "../server/aiSettings.js";
const APP_ID_PATTERN = /^app_[a-z0-9]{6,32}$/;

const requests = new Map<string, { at: number; count: number }>();

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET")
    return res
      .status(200)
      .json({
        ...aiStatus(process.env),
        editable: true,
        storage: "device",
      });
  if (req.method !== "POST")
    return res.status(405).json({ message: "仅支持读取或测试连接。" });
  if (!APP_ID_PATTERN.test(String(req.body?.appId || '')))
    return res.status(403).json({ message: "数据空间不匹配。" });
  if (req.body?.action !== "test")
    return res.status(400).json({ message: "仅支持测试当前设备配置。" });
  const ip = String(req.headers["x-forwarded-for"] || "local").split(",")[0],
    now = Date.now();
  let row = requests.get(ip);
  if (!row || now - row.at > 60000) {
    row = { at: now, count: 0 };
    requests.set(ip, row);
  }
  if (++row.count > 10)
    return res.status(429).json({ message: "测试较频繁，请稍后重试。" });
  if (requests.size > 1000)
    for (const [key, value] of requests)
      if (now - value.at > 60000) requests.delete(key);
  try {
    return res.status(200).json(await testAiConnection(req.body, process.env));
  } catch (error) {
    return res.status(502).json({
      message:
        error instanceof Error ? error.message : "连接失败，请重试。",
    });
  }
}
