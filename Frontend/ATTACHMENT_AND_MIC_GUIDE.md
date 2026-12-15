# Attachment and Mic Buttons: How They Work

Both features live in `src/page/Hero.jsx`. They are frontend-only. Nothing in the API calls or backend was changed.

---

## 1. Attachment button (paperclip)

### What it does
- Click the paperclip to open the file picker.
- Chosen files appear as chips above the text box, each with a name, size and an **X** to remove it.
- Max **5 files**, max **10 MB** each. Anything over the limit shows an error toast.
- When you send, the file names show on your message bubble and the chips are cleared.

### How it works
1. A hidden `<input type="file" multiple>` sits next to the button. The paperclip calls `fileInputRef.current.click()` to open it.
2. `handleFilesPicked` checks the size and count limits, then stores each file in the `attachments` state:
   ```js
   { id, name, size, type, file }   // `file` is the real File object
   ```
3. The input is reset (`event.target.value = ""`) so the same file can be picked again.
4. `removeAttachment(id)` filters one file out of the state.
5. In `sendMessage`, a light copy (`id`, `name`, `size`) is saved on the user message so the bubble can show it. Then `setAttachments([])` clears the composer.

### Change the allowed types or limits
Edit these constants near the top of `Hero.jsx`:
```js
const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FILES = "image/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx";
```

### Current limitation: files are not uploaded yet
Your `saveMessage` endpoint only takes `{ conversationId, role, content }`, so the files stay in the browser. Each chip holds the real `File` object, so uploading is a small next step.

**Frontend:** send `FormData` instead of JSON, for example in `sendMessage`:
```js
const form = new FormData();
form.append("conversationId", activeChat);
form.append("role", "user");
form.append("content", text);
attachments.forEach((item) => form.append("files", item.file));

await api.post("/chat/converstion/saveMessage", form); // axios sets the multipart header itself
```

**Backend (Express):** add `multer` to the Chat service:
```js
import multer from "multer";
const upload = multer({ dest: "uploads/", limits: { fileSize: 10 * 1024 * 1024 } });

router.post("/saveMessage", upload.array("files", 5), saveMessageController);
// in the controller: req.body.content, req.files (name, path, mimetype, size)
```
Store the file path or URL with the message in your database. For production, upload to S3, Firebase Storage or Cloudinary instead of local disk.

If you want the AI to read the file, extract the text on the server (for PDFs, DOCX and so on) and add it to the prompt, or pass images to a vision model.

---

## 2. Mic button (voice to text)

### What it does
1. Click the mic. It turns **blue** and pulses, and the placeholder says "Listening...".
2. Speak. Your words appear in the text box as you talk.
3. Click the mic again. It returns to its default grey, and the text stays in the box for you to edit or send.

### How it works
It uses the browser's built-in **Web Speech API**, so there is no library or API key.

```js
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
```

`toggleMic` does the following:
- **Mic on:** creates a recognizer with `continuous = true` (keeps listening until you stop it) and `interimResults = true` (shows words while you speak). It remembers the text already in the box in `speechBaseRef`.
- **`onresult`:** confirmed phrases go into `speechFinalRef`, and the phrase still being spoken is the "interim" text. The box is set to `base + final + interim`. Your existing text is never lost.
- **Mic off:** calls `recognition.stop()`. `onend` sets `isListening` to `false`, so the button goes back to normal.
- **Typing while the mic is on:** the `onChange` handler resets the base text to what you typed, so speech continues after your edit.
- **Sending while the mic is on:** `stopListening(true)` stops it and drops any late results, so the cleared box doesn't refill.
- **Leaving the page:** a cleanup effect aborts the recognizer.

The blue state is just the `isListening` flag:
```jsx
className={isListening ? "bg-blue-500/20 text-blue-400" : "text-neutral-500 hover:..."}
```

### Browser support and requirements
| Browser | Works? |
|---|---|
| Chrome / Edge (desktop and Android) | Yes |
| Safari (macOS / iOS) | Yes |
| Firefox | No, an error toast is shown |

- It only works on **HTTPS or `localhost`**.
- The browser asks for microphone permission the first time. If it is blocked, you get a toast.
- Chrome sends the audio to Google's servers, so it needs an internet connection.
- The language follows the browser (`navigator.language`). To force one, set it explicitly, e.g. `recognition.lang = "hi-IN"` for Hindi or `"en-IN"` for Indian English.

### If you need it in every browser
Record audio with `MediaRecorder` and send it to a speech-to-text API (OpenAI Whisper, Deepgram, Google STT) through your backend, then put the returned text into `setPrompt`. This is more work and costs money, but it is consistent across browsers.

---

## 3. Testing checklist
- [ ] Attach 1 file, then 6 files (the 6th is rejected with a toast).
- [ ] Attach a file over 10 MB (rejected).
- [ ] Remove a chip with X, then re-attach the same file.
- [ ] Send a message with files: names show on the bubble and the chips clear.
- [ ] Click the mic: it turns blue, then speak and watch the text appear.
- [ ] Click the mic again: it goes back to grey and the text remains.
- [ ] Type some text, use the mic: the speech is added after your text.
- [ ] Deny microphone permission: an error toast appears and the button resets.
