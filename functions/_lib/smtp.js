import { connect } from "cloudflare:sockets";

const te = new TextEncoder();
const td = new TextDecoder();

function b64Utf8(str) {
  const bytes = te.encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function encodeMimeHeader(text) {
  return `=?UTF-8?B?${b64Utf8(text)}?=`;
}

function dotStuff(text) {
  return text.replace(/\r?\n/g, "\r\n").replace(/(^|\r\n)\./g, "$1..");
}

async function withTimeout(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`SMTP 超时（${label}）`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

class SmtpClient {
  constructor(socket) {
    this.socket = socket;
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
    this.buf = "";
  }

  async readResponse() {
    while (true) {
      const lines = this.buf.split("\r\n");
      // 查找最后一行完整响应（前3位数字+空格）
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i];
        if (/^\d{3} /.test(line)) {
          const code = parseInt(line.slice(0, 3), 10);
          const full = lines.slice(0, i + 1).join("\n");
          this.buf = lines.slice(i + 1).join("\r\n");
          return { code, text: full };
        }
      }
      const { value, done } = await withTimeout(this.reader.read(), 10000, "read");
      if (done) throw new Error("SMTP 连接意外关闭");
      this.buf += td.decode(value, { stream: true });
    }
  }

  async cmd(line, expectedCodes) {
    if (line !== null) {
      await withTimeout(this.writer.write(te.encode(line + "\r\n")), 8000, "write");
    }
    const res = await this.readResponse();
    if (!expectedCodes.includes(res.code)) {
      throw new Error(`SMTP 错误 ${res.code}: ${res.text}`);
    }
    return res;
  }

  async close() {
    try {
      this.reader.releaseLock();
    } catch {}
    try {
      this.writer.releaseLock();
    } catch {}
    try {
      await this.socket.close();
    } catch {}
  }
}

export async function sendMail(env, { to, subject, text, html }) {
  const host = env.SMTP_HOST || "smtp.qq.com";
  const port = Number(env.SMTP_PORT || 465);
  const user = env.SMTP_USER;
  const pass = env.SMTP_PASS;
  const fromEmail = env.SMTP_FROM || user;
  const fromName = env.SMTP_FROM_NAME || "棍母电竞";

  if (!user || !pass) {
    throw new Error("未配置 SMTP_USER 或 SMTP_PASS（QQ 邮箱授权码）");
  }

  // QQ 邮箱 465 端口使用隐式 TLS
  const socket = connect({ hostname: host, port }, { secureTransport: "on" });
  const client = new SmtpClient(socket);
  try {
    await withTimeout(socket.opened, 10000, "connect");
    await client.cmd(null, [220]);
    await client.cmd("EHLO gmdj.abnt.it", [250]);
    await client.cmd("AUTH LOGIN", [334]);
    await client.cmd(b64Utf8(user), [334]);
    await client.cmd(b64Utf8(pass), [235]);
    await client.cmd(`MAIL FROM:<${fromEmail}>`, [250]);
    await client.cmd(`RCPT TO:<${to}>`, [250, 251]);
    await client.cmd("DATA", [354]);

    const boundary = "b_" + Math.random().toString(36).slice(2, 14);
    const headers = [
      `From: ${encodeMimeHeader(fromName)} <${fromEmail}>`,
      `To: <${to}>`,
      `Subject: ${encodeMimeHeader(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ].join("\r\n");

    const bodyParts = [
      `--${boundary}`,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: base64`,
      ``,
      b64Utf8(text || ""),
      `--${boundary}`,
      `Content-Type: text/html; charset=UTF-8`,
      `Content-Transfer-Encoding: base64`,
      ``,
      b64Utf8(html || `<pre>${text || ""}</pre>`),
      `--${boundary}--`,
      `.`,
    ].join("\r\n");

    await withTimeout(client.writer.write(te.encode(dotStuff(headers + "\r\n\r\n" + bodyParts) + "\r\n")), 10000, "data");
    const dataRes = await client.readResponse();
    if (dataRes.code !== 250) {
      throw new Error(`SMTP DATA 失败 ${dataRes.code}: ${dataRes.text}`);
    }
    try {
      await client.cmd("QUIT", [221]);
    } catch {}
  } finally {
    await client.close();
  }
}
