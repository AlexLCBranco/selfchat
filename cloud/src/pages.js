// The only pages served without a login. Dark by default. The app itself is served from here
// at switch-over (SC-22c); until then a signed-in device sees a short placeholder.
const shell = (title, body) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b141a; color: #e9edef; font: 16px/1.4 system-ui, sans-serif; }
  main { width: min(360px, calc(100vw - 32px)); }
  h1 { font-size: 22px; font-weight: 600; margin: 0 0 16px; }
  input, button { width: 100%; box-sizing: border-box; font: inherit; padding: 12px; border-radius: 8px; border: 1px solid #2a3942; }
  input { background: #202c33; color: inherit; margin-bottom: 12px; }
  button { background: #00a884; color: #0b141a; border: 0; font-weight: 600; cursor: pointer; }
  button:disabled { opacity: .6; cursor: default; }
  p.error { color: #f15c6d; min-height: 1.4em; margin: 12px 0 0; }
</style>
</head>
<body><main>${body}</main></body>
</html>`;

export const loginPage = () => shell("SelfChat — sign in", `
<h1>SelfChat</h1>
<form id="login">
  <input id="password" type="password" autocomplete="current-password" placeholder="Password" required autofocus>
  <button id="submit" type="submit">Sign in</button>
  <p class="error" id="error" role="alert"></p>
</form>
<script>
document.getElementById("login").addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.getElementById("submit");
  const error = document.getElementById("error");
  button.disabled = true;
  error.textContent = "";
  try {
    const response = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json", "x-selfchat": "1" }, body: JSON.stringify({ password: document.getElementById("password").value, device: navigator.userAgent.slice(0, 100) }) });
    if (response.ok) { location.reload(); return; }
    const body = await response.json().catch(() => ({}));
    error.textContent = body.error?.message || "Sign-in failed (" + response.status + ")";
  } catch (_) {
    error.textContent = "No connection. Try again.";
  }
  button.disabled = false;
});
</script>`);

export const signedInPage = () => shell("SelfChat", `
<h1>SelfChat</h1>
<p>Signed in. The app moves to this address at switch-over.</p>
<button id="logout">Sign out of this device</button>
<script>
document.getElementById("logout").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST", headers: { "x-selfchat": "1" } });
  location.reload();
});
</script>`);
