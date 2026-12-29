const { lookup } = require('node:dns/promises');
const { isIP } = require('node:net');
const nodemailer = require('nodemailer');
const isEmail = require('validator/lib/isEmail');

function mailer(env = process.env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, SMTP_FROM: from } = env;
  const port = Number(env.SMTP_PORT || 587);
  if (!host || !user || !pass || !from || !isEmail(from) ||
      !Number.isInteger(port) || port < 1 || port > 65535) return null;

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
    const smtp = await transport();
    const result = await smtp.sendMail({
      from: { name: 'VaadaTrack', address: from }, to: { address: email },
      subject: reset ? 'Reset your VaadaTrack password' : 'Verify your VaadaTrack email address',
      text: 'Your VaadaTrack ' + action + ' code is ' + code + '. It expires in 10 minutes.\n\n' +
        'Enter it only on the VaadaTrack ' + action + ' page. Never share it. ' +
        'If you did not request this code, ignore this email.',
    });
    if (!result.accepted?.length) throw new Error('Mail rejected');
  }
  send.verify = async () => (await transport()).verify();
  return send;
}
module.exports = { mailer };
