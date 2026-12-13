import nodemailer from 'nodemailer';

export function createMail(config) {
  const settings = config.smtp;
  const transport = settings ? nodemailer.createTransport({
    host: settings.host, port: settings.port, secure: settings.secure,
    requireTLS: !settings.secure && !settings.allowPlaintext,
    auth: settings.user ? { user: settings.user, pass: settings.password } : undefined,
    connectionTimeout: 4700, greetingTimeout: 4700, socketTimeout: 6000,
  }) : null;
  const send = (to, subject, text) => transport?.sendMail({ from: settings.from, to, subject, text });
  return {
    canReset: !!transport, canAlert: !!(transport && config.adminEmail),
    newEnquiry: reference => send(config.adminEmail, `New visa enquiry ${reference}`, `A new enquiry has been saved. Reference: ${reference}.\nSign in to the admin workspace: ${config.frontendUrl}/admin`),
    resetPassword: (address, token) => send(address, 'Reset your PRIME MERIDIAN OVERSEAS password', `Open this link to reset your password. It expires after 20 minutes.\n${config.frontendUrl}/reset-password#${new URLSearchParams({ token })}\nIf you did not request this, you can ignore this email.`),
    applicationUpdate: (address, reference) => send(address, 'Your application has an update', `An update for ${reference} is available. Sign in to the secure portal: ${config.frontendUrl}/portal`),
  };
}