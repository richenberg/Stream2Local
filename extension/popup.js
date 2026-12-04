const PORT = 47831
const $ = (id) => document.getElementById(id)
const status = (msg, cls) => {
  $('status').textContent = msg
  $('status').className = cls || ''
}

chrome.storage.local.get('token').then(({ token }) => token && ($('token').value = token))
$('token').addEventListener('change', (e) => chrome.storage.local.set({ token: e.target.value.trim() }))

async function send(all) {
  const token = $('token').value.trim()
  if (!token) return status('Paste the token from the app first.', 'err')
  let cookies
  if (all) {
    cookies = await chrome.cookies.getAll({})
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    const host = new URL(tab.url).hostname
    // Include the parent domain so login cookies set on e.g. ".globo.com" come along.
    const base = host.split('.').slice(-2).join('.')
    cookies = await chrome.cookies.getAll({ domain: base })
  }
  const body = cookies.map((c) => ({
    domain: c.domain,
    name: c.name,
    value: c.value,
    path: c.path,
    secure: c.secure,
    httpOnly: c.httpOnly,
    expirationDate: c.expirationDate
  }))
  status('Sending…')
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/cookies`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-s2l-token': token },
      body: JSON.stringify(body)
    })
    if (res.status === 401) return status('Wrong token.', 'err')
    if (!res.ok) return status(`Error: ${await res.text()}`, 'err')
    const { imported } = await res.json()
    status(`Sent ${imported} cookies ✓`, 'ok')
  } catch {
    status('Stream2Local is not running.', 'err')
  }
}

$('site').addEventListener('click', () => send(false))
$('all').addEventListener('click', () => send(true))
