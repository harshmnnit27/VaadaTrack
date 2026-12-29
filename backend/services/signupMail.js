const { lookup } = require('node:dns/promises');
const { isIP } = require('node:net');
const nodemailer = require('nodemailer');
const isEmail = require('validator/lib/isEmail');

function mailer(env = process.env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, SMTP_FROM: from } = env;
  const port = Number(env.SMTP_PORT || 587);
  const key = env.BREVO_API_KEY?.trim();
  if (!from || !isEmail(from)) return null;
  if (!key && (!host || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535)) return null;

  async function brevo(path, payload) {
    const response = await fetch('https://api.brevo.com/v3/' + path, {
      method: payload ? 'POST' : 'GET',
      headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
      redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Mail provider rejected request');
    return response.json();
  }

  // Resolve via the OS, retaining the provider hostname for TLS verification.
  async function transport() {
    const addresses = await lookup(host, { all: true });
    const endpoint = addresses.find(item => item.family === 4) || addresses[0];
    return nodemailer.createTransport({
      host: endpoint.address, port, secure: port === 465, requireTLS: true, auth: { user, pass },
      tls: isIP(host) ? {} : { servername: host },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
      disableFileAccess: true, disableUrlAccess: true,
    });
  }
  async function send(email, code, reset = false) {
    const action = reset ? 'password reset' : 'sign-up';
    const message = {
      subject: reset ? 'Reset your VaadaTrack password' : 'Verify your VaadaTrack email address',
      text: 'Your VaadaTrack ' + action + ' code is ' + code + '. It expires in 10 minutes.\n\n' +
        'Enter it only on the VaadaTrack ' + action + ' page. Never share it. ' +
        'If you did not request this code, ignore this email.',
    };
    if (key) {
      const result = await brevo('smtp/email', {
        sender: { name: 'VaadaTrack', email: from }, to: [{ email }],
        subject: message.subject, textContent: message.text,
      });
      if (!result.messageId) throw new Error('Mail acceptance unconfirmed');
      return;
    }
    const smtp = await transport();
    const result = await smtp.sendMail({
      from: { name: 'VaadaTrack', address: from }, to: { address: email }, ...message,
    });
    if (!result.accepted?.length) throw new Error('Mail rejected');
  }
  send.verify = async () => {
    if (!key) return (await transport()).verify();
    const { senders } = await brevo('senders');
    if (!senders?.some(s => s.active && s.email.toLowerCase() === from.toLowerCase())) {
      throw new Error('Sender is not active');
    }
    return true;
  };
  return send;
}
module.exports = { mailer };
