// WhatsApp order updates.
// 1) If Meta WhatsApp Cloud API is configured, send the approved template automatically.
// 2) Otherwise build a wa.me link with the message ready to send from the cafe's WhatsApp.

export function isCloudConfigured() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_READY_TEMPLATE);
}

export function buildMessage(order, status) {
  const table = order.tableLabel || 'your table';
  const lines = {
    pending: `Hi ${order.customerName}, we received your ApnaBuzz order. Token #${order.tokenNumber} (${table}). We will start it shortly.`,
    accepted: `Hi ${order.customerName}, ApnaBuzz accepted your order. Token #${order.tokenNumber} (${table}). Your food is being prepared fresh.`,
    preparing: `Hi ${order.customerName}, your ApnaBuzz order Token #${order.tokenNumber} (${table}) is being prepared.`,
    ready: `Hi ${order.customerName}, your ApnaBuzz order Token #${order.tokenNumber} (${table}) is READY! Please collect it at the counter.`,
    completed: `Thank you ${order.customerName}! Hope you enjoyed your ApnaBuzz order (Token #${order.tokenNumber}). Visit again soon!`,
    rejected: `Hi ${order.customerName}, sorry! Your ApnaBuzz order Token #${order.tokenNumber} could not be accepted. Please ask our staff for help.`,
    cancelled: `Hi ${order.customerName}, your ApnaBuzz order Token #${order.tokenNumber} was cancelled. Please ask our staff if you need help.`,
  };
  return lines[status] || `Hi ${order.customerName}, your ApnaBuzz order Token #${order.tokenNumber} (${table}) status is now: ${status}.`;
}

export function waLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

// Sends the approved utility template: {{1}} name, {{2}} token, {{3}} table.
export async function sendReadyTemplate(order) {
  const { WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_READY_TEMPLATE, WHATSAPP_TEMPLATE_LANGUAGE, WHATSAPP_API_VERSION } = process.env;
  if (!isCloudConfigured()) return { sent: false, error: 'WhatsApp Cloud API is not configured.' };
  try {
    const version = WHATSAPP_API_VERSION || 'v22.0';
    const to = order.customerPhone.replace('+', '');
    const response = await fetch(`https://graph.facebook.com/${version}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: WHATSAPP_READY_TEMPLATE,
          language: { code: WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', text: String(order.customerName || 'Customer').slice(0, 60) },
              { type: 'text', text: `#${order.tokenNumber}` },
              { type: 'text', text: String(order.tableLabel || 'your table').slice(0, 30) },
            ],
          }],
        },
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error?.message || `WhatsApp API error (${response.status})`);
    return { sent: true, messageId: payload?.messages?.[0]?.id || null };
  } catch (error) {
    return { sent: false, error: String(error.message || 'WhatsApp send failed').slice(0, 300) };
  }
}
