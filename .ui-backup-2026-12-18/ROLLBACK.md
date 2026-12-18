# UI fix pass of 2026-12-18: how to roll back

Originals of the 11 files that were changed are in this folder, with the same paths as in Frontend/:

  src/page/Hero.jsx
  src/components/sidePanel/LoggedInSidebar.jsx
  src/components/sidePanel/LoggedOutSidebar.jsx
  src/components/header/LoginHeader.jsx
  src/components/header/Logoutheader.jsx
  src/components/PricingModal.jsx
  src/components/MessageImages.jsx
  src/components/AssistantContent.jsx
  src/index.css
  src/features/conversation/agentMessage.js
  index.html

To roll back, copy each file over its counterpart in SlothAi/Frontend/.
Nothing outside Frontend/ was changed in this pass.
