import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

transporter.verify((error) => {
  if (error) console.error('[Email] Transporter verify failed:', error.message);
  else console.log('[Email] Transporter ready, sending as:', process.env.EMAIL_USER);
});

const sendEmail = (to: string, subject: string, html: string) => {
  console.log(`[Email] Sending to: ${to} | Subject: ${subject}`);
  return transporter.sendMail({
    from: `"Cronitor Alerts" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
  }).then(info => {
    console.log('[Email] Sent successfully:', info.messageId);
    return info;
  });
};

export const buildFailureEmail = (jobId: string, message: string) => `
<div style="font-family:sans-serif;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
  <div style="background:#dc2626;padding:20px 24px">
    <h2 style="color:#fff;margin:0">❌ Job Failed</h2>
  </div>
  <div style="padding:24px">
    <p style="margin:0 0 12px"><strong>Job ID:</strong> ${jobId}</p>
    <p style="margin:0 0 12px"><strong>Status:</strong> <span style="color:#dc2626">FAILED</span></p>
    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:12px;font-size:13px;color:#7f1d1d;white-space:pre-wrap">${message || 'No message provided'}</div>
    <p style="margin:16px 0 0;font-size:12px;color:#6b7280">This alert was sent by Cronitor. Please investigate the job immediately.</p>
  </div>
</div>`;

export const buildRiskEmail = (
  jobId: string,
  jobName: string,
  riskLevel: string,
  probability: number,
  riskFactors: string[],
  recommendation: string,
) => {
  const color = riskLevel === 'HIGH' ? '#ea580c' : '#ca8a04';
  const factorItems = riskFactors
    .slice(0, 5)
    .map(f => `<li style="margin-bottom:4px">${f}</li>`)
    .join('');
  return `
<div style="font-family:sans-serif;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
  <div style="background:${color};padding:20px 24px">
    <h2 style="color:#fff;margin:0">⚠️ ${riskLevel} Risk Detected — Job May Fail</h2>
  </div>
  <div style="padding:24px">
    <p style="margin:0 0 8px"><strong>Job:</strong> ${jobName} <span style="color:#6b7280;font-size:13px">(${jobId})</span></p>
    <p style="margin:0 0 8px"><strong>Failure Probability:</strong> <span style="color:${color};font-weight:bold">${(probability * 100).toFixed(1)}%</span></p>
    <p style="margin:0 0 12px"><strong>Risk Level:</strong> <span style="color:${color};font-weight:bold">${riskLevel}</span></p>
    <p style="margin:0 0 6px;font-weight:600">Risk Factors:</p>
    <ul style="margin:0 0 16px;padding-left:20px;font-size:13px;color:#374151">${factorItems}</ul>
    <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:12px;font-size:13px;color:#78350f">
      <strong>Recommendation:</strong> ${recommendation}
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:#6b7280">This is a proactive alert from Cronitor AI. The job has not failed yet — please review before the next run.</p>
  </div>
</div>`;
};

export default sendEmail;
