/**
 * Prodquiz embed widget.
 *
 * Inline:
 *   <div id="prodquiz"></div>
 *   <script src="https://YOUR_APP/widget.js"
 *           data-quiz="find-your-skincare-routine"
 *           data-shop="your-store.myshopify.com"
 *           data-mode="inline"
 *           data-target="#prodquiz"></script>
 *
 * Popup (floating launcher button):
 *   <script src="https://YOUR_APP/widget.js"
 *           data-quiz="find-your-skincare-routine"
 *           data-shop="your-store.myshopify.com"
 *           data-mode="popup"
 *           data-button-text="Take the quiz"></script>
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;

  var origin = new URL(script.src).origin;
  var quiz = script.getAttribute("data-quiz");
  var shop = script.getAttribute("data-shop") || "";
  var mode = script.getAttribute("data-mode") || "inline";
  var target = script.getAttribute("data-target");
  var buttonText = script.getAttribute("data-button-text") || "Take the quiz";
  var accent = script.getAttribute("data-accent") || "#5b3df5";

  if (!quiz) {
    console.error("[prodquiz] missing data-quiz attribute");
    return;
  }

  function buildIframe() {
    var url =
      origin + "/quiz/" + encodeURIComponent(quiz) + "?embed=1" + (shop ? "&shop=" + encodeURIComponent(shop) : "");
    var iframe = document.createElement("iframe");
    iframe.src = url;
    iframe.setAttribute("title", "Product quiz");
    iframe.setAttribute("loading", "lazy");
    iframe.style.width = "100%";
    iframe.style.border = "0";
    iframe.style.minHeight = "520px";
    iframe.style.transition = "height 0.2s ease";
    iframe.setAttribute("scrolling", "no");
    iframe.setAttribute("allowtransparency", "true");
    return iframe;
  }

  // Auto-resize iframes from the player's postMessage.
  window.addEventListener("message", function (e) {
    if (e.origin !== origin || !e.data || e.data.type !== "prodquiz:resize") return;
    var frames = document.querySelectorAll("iframe[data-prodquiz]");
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow === e.source) {
        frames[i].style.height = e.data.height + 24 + "px";
      }
    }
  });

  function mountInline() {
    var host = target ? document.querySelector(target) : null;
    if (!host) {
      host = document.createElement("div");
      script.parentNode.insertBefore(host, script);
    }
    var iframe = buildIframe();
    iframe.setAttribute("data-prodquiz", "1");
    host.appendChild(iframe);
  }

  function mountPopup() {
    var btn = document.createElement("button");
    btn.textContent = buttonText;
    btn.style.cssText =
      "position:fixed;right:20px;bottom:20px;z-index:99998;background:" +
      accent +
      ";color:#fff;border:0;border-radius:999px;padding:14px 22px;font-size:15px;font-weight:600;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,0.18);font-family:inherit;";

    var overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:99999;background:rgba(16,24,40,0.55);display:none;align-items:center;justify-content:center;padding:16px;";

    var modal = document.createElement("div");
    modal.style.cssText =
      "position:relative;width:100%;max-width:640px;max-height:92vh;overflow:auto;border-radius:16px;background:transparent;";

    var close = document.createElement("button");
    close.innerHTML = "&times;";
    close.setAttribute("aria-label", "Close");
    close.style.cssText =
      "position:absolute;top:6px;right:10px;z-index:2;background:#fff;color:#101828;border:0;border-radius:999px;width:34px;height:34px;font-size:22px;line-height:1;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.15);";

    var iframe = buildIframe();
    iframe.setAttribute("data-prodquiz", "1");

    modal.appendChild(close);
    modal.appendChild(iframe);
    overlay.appendChild(modal);

    function open() {
      overlay.style.display = "flex";
    }
    function hide() {
      overlay.style.display = "none";
    }
    btn.addEventListener("click", open);
    close.addEventListener("click", hide);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) hide();
    });

    document.body.appendChild(btn);
    document.body.appendChild(overlay);
  }

  function init() {
    if (mode === "popup") mountPopup();
    else mountInline();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
