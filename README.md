# Bolo Studio
A two-person live interpreter and local voice-note workbench: record or upload a clip, edit its transcript, translate into another language, play synthesized speech, and copy text into WhatsApp or any other app. No WhatsApp login or connection.

## Quick start (Node.js 20+)
1. Clone or download this repository and open a terminal in its folder.
2. Run `npm ci`, then `node server.mjs` and open **http://127.0.0.1:4173/live**. Try the sample without a key, or use **Voice notes** for the file and recording workbench.
3. For transcription, translation and speech synthesis, create your own key in the [Sarvam dashboard](https://indus.sarvam.ai/key-management). Set `SARVAM_API_KEY` locally and restart. Don't paste the key into ChatGPT or put it in code.

Bash (the key isn't shown or written into shell history):
```sh
read -rsp 'Sarvam API key: ' SARVAM_API_KEY; echo
export SARVAM_API_KEY
node server.mjs
```
PowerShell 7+ (the entered value isn't echoed):
```powershell
$env:SARVAM_API_KEY = Read-Host 'Sarvam API key' -MaskInput
node server.mjs
```

The app listens only on your own computer. Audio/text is sent to Sarvam only for the corresponding API action; Sarvam billing and data handling apply. No account migration, message reading, auto-replies, or app-side audio storage. Use audio under 30 seconds and 8 MB. The transcript and translations may contain mistakes, particularly with names or code-mixed phrases. For speech playback, match the selected language to the note.

APIs: [Saaras v4](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe), [Sarvam Translate](https://docs.sarvam.ai/api-reference/text/translate-text), [Bulbul v3](https://docs.sarvam.ai/api-reference/text-to-speech/convert). Run `npm test` for local tests, including simulated Sarvam responses. A real API key is needed for a live provider test.

## Live Interpreter

Open **Live Interpreter** from the home page. Choose each person's language, tap their Talk button, wait for Listening, and tap Finish after they speak. Original words appear as they speak; the translated caption arrives after the turn. For supported languages, automatic playback is on by default. Use **Stop audio** or tap either speaker to interrupt playback. Use **Auto-finish** to submit after about 1.1 seconds of quiet once there is an interim caption. It is off by default, and **Finish** is always available while listening. Background sound may keep a turn open, and a long mid-sentence pause may end it early. Language and toggle choices are remembered in the browser; captions are not saved. If the browser blocks autoplay, use the audio controls.

Works with 22 supported Indian languages plus English for text; audio playback is available for 11 languages. The sample is offline. Real turns need an internet connection and a Sarvam key with realtime speech access. Get both people's permission before streaming microphone audio. This is designed for two people sharing a device, not phone calls.

### Check important numbers

After each translation, Bolo highlights written numeric details like times, rupee amounts, and some stand or platform labels. It compares the two captions, including when they use different scripts, and flags numeric differences for you to check with the other speaker. **Mark checked** is a manual note for that turn, not a verdict on translation quality. This does not check spelled-out numbers, names, or meaning. Try the offline Odia–Kannada station example to see one intentionally incorrect time. The comparison runs locally and uses no extra API calls.
