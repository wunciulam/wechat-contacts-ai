import { aiStatus } from "../server/aiProvider.js";

// Hosted instances use server-managed credentials. A public endpoint cannot overwrite them.
export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET")
    return res
      .status(200)
      .json({
        ...aiStatus(process.env),
        editable: false,
      });
  return res.status(403).json({ message: "此部署的密钥由服务端管理员配置。" });
}
