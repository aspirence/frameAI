# The narration's voice: which one to pick, and how to set it up

Before each new film, Claude asks which voice should speak the narration. Pick one, and Claude takes you through its setup. This is the
same setup in full.

| | How it sounds | What it costs | What you set up |
|---|---|---|---|
| **Sarvam AI** (Hindi only) | natural Hindi | a new account has ₹100 of free credit, about an hour of voice; then about ₹2 a minute plus GST | once, about 3 minutes |
| **ElevenLabs** | natural, in Hindi and many other languages | your ElevenLabs credits: about 900 a minute with a key, 1,800 with the connector | once, about 5 minutes |
| **Free voice** | clear in English, flat in Hindi | nothing | nothing |
| **Your own recording** | like you | nothing | nothing: read the script and attach the audio |

The free voice is Kokoro (`core/tts/tts.py`), which runs offline. Its Hindi can be understood, but it blurs aspirated consonants (ख comes
out close to क) and stumbles on English words written in Devanagari.

# Sarvam AI: natural Hindi

Sarvam AI is an Indian voice service. The voice is made with your own Sarvam account, so you pay Sarvam directly and fps.video adds nothing.
There's no website to allow in Claude: in a chat, fps.video asks Sarvam for the voice, and it comes back through the frameAI connector.

## Set it up, once

Claude takes you through this in the chat.

1. **In a Claude chat, connect frameAI first.** (In Claude Code on your own computer, skip this. Is frameAI in your connectors already? Open
   it there, and press **Connect** if it isn't connected.)
   1. Open [this link](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=frameAI&connectorUrl=https%3A%2F%2Ffps.video%2Fmcp),
      on a computer if you can: adding frameAI on a phone may not work yet, but using it there does. The name and address are already
      filled in: press **Continue**, if it's there, and **Add**.
   2. Press **Connect**, sign in to fps.video with the mobile number you bought frameAI with, and press **Allow**.
   3. Go back to your chat, press **+**, then **Connectors**, and turn frameAI on.

   By hand: in Claude, open **Customize → Connectors → + → Add custom connector** and enter `https://fps.video/mcp`. Claude's Free plan
   allows one custom connector. On a Team or Enterprise plan, an owner adds it first.
2. **Make your Sarvam key.** Open [indus.sarvam.ai/key-management](https://indus.sarvam.ai/key-management) and sign up. Under API Keys, create
   a new key and copy it right away, because it's shown only once.
3. **Paste the key in your chat.** Claude has it checked, tells you the voice is set, and goes on with your film.

The key stays in that chat's history, so don't share the chat. If you'd rather not paste it in one, save it at
[fps.video/account/voice](https://fps.video/account/voice), signed in with the same mobile number, and tell Claude it's done (Claude chats
only).

From then on, pick Sarvam AI when Claude asks, and say whose voice you'd like: a narrator, a news reader, an ad, a reel, a dramatic story,
a children's story or a devotional voice.

## Good to know

- From a Claude chat, the key is kept encrypted on fps.video and used only for your films' voice. You can change or remove it at
  [fps.video/account/voice](https://fps.video/account/voice). On your own computer, it's kept in the library's `.env` file.
- Claude may ask you to allow frameAI's voice tool the first time it uses it.
- A changed line is made again on its own, so you pay only for that line.
- When you publish the film, say that the voice is AI-made where the platform or the law asks you to.

# ElevenLabs: natural voices in many languages

ElevenLabs speaks Hindi and Tamil with every current model. Its newer models (eleven_v3, eleven_v4) add many more languages: ElevenLabs'
models page lists them.

## Three ways to connect it

| | What you set up | Best for |
|---|---|---|
| **1. The ElevenLabs connector** | the connector, and one setting in Claude (or attach the audio yourself) | a Claude chat: no API key at all |
| **2. An API key** | a key, and in a chat one setting | your own computer, or subtitles timed exactly word by word |
| **3. Make the audio yourself** | nothing | when you don't want to connect anything |

## What it costs

ElevenLabs charges by the character of text spoken, and a minute of narration is about 900 characters.

- **With the connector**, a minute costs about 1,800 credits: it makes two takes to choose from, and both are charged. Don't ask for the
  narration again while it's still being made, or because it won't download: each request is charged.
- **With an API key**, a minute costs about 900. frameAI keeps every line it has made, so running the film again pays only for lines
  whose text, voice or settings changed.

The free plan includes 10,000 credits a month on the quality models. That is enough to try it, but the free plan can't use voices from
the Voice Library through the API. ElevenLabs may also refuse an API key from a free account used on cloud servers, and a Claude chat's
sandbox is one. For films you publish or sell, check ElevenLabs' plans and terms: its paid plans include commercial use.

## Pick a voice

- The default voices in **Voices** work on every plan and speak Hindi with the multilingual models, with a slight accent.
- For a native Hindi voice, open the **Voice Library**, filter by language (Hindi), listen to a few and choose **Add to my voices** for the
  one you like. Then tell Claude its name: the connector can use any voice in your workspace. With an API key, Voice Library voices need a
  paid plan.
- With an API key you can also give the voice's ID (**Copy voice ID** in the voice's menu).

## 1. The ElevenLabs connector: the easiest way in a Claude chat

Claude can use your ElevenLabs account through its connector, signed in with your ElevenLabs login. No API key goes into the chat.

1. **Add the connector.** In Claude, open **Customize → Connectors**, press **+** and add **ElevenLabs** (or **ElevenCreative**). If
   neither is listed, choose **Add custom connector**, name it `ElevenLabs` and enter `https://api.elevenlabs.io/v1/mcp`. Sign in to
   ElevenLabs, choose your workspace and select **Authorize**. You do this once, not in every chat. In a chat that was already open, press
   **+**, then **Connectors**, and turn it on.
2. **Let Claude download the audio.** ElevenLabs makes the voice on its own servers and gives Claude a link on
   `elevenlabsusercontent.com`. A chat's sandbox can't open that website until you allow it, once:
   1. In Claude, open **Settings → Capabilities** and turn on **Use the internet while making files**.
   2. Next to **Allowed websites**, click **Manage**.
   3. Under **Add a website**, add `elevenlabsusercontent.com`.

   In the older layout these are called **Allow network egress** and **Additional allowed domains**. On a Team or Enterprise plan, an
   owner sets it in **Organization settings → Capabilities**. The Free plan has no **Allowed websites**: attach the audio instead (below).
   Then start a new chat, because one that was already open may keep the old setting.
3. **Make the film.** When frameAI asks about the voice, choose ElevenLabs and name the voice. Claude has the connector speak the
   whole narration, each line as its own paragraph. The connector makes two takes, and you can listen to both in the chat: say which
   one to use. frameAI downloads that take and cuts it into the film's lines.

**Still blocked in a new chat?** Some people report that Claude ignores single websites they add. In the same place, set **Which sites to
allow** to **Any website** (older layout: **All domains**). That lets code in your chats reach the whole internet, which Anthropic calls
the riskiest choice, so you may want to switch it back after the film.

**Don't want to change the setting?** Attach the audio: when the takes are ready, download the one you like from the player in the chat (or
from your ElevenLabs account) and attach the file to the chat. frameAI uses it the same way.

The connector's audio comes without timing for each word, so frameAI estimates where each word falls. Subtitles shown a line at a
time are unaffected; subtitles that light up word by word are close but not exact. For exact word timing, use an API key.

## 2. An API key

### Make the key

1. Sign in at [elevenlabs.io](https://elevenlabs.io). Open **Developers → API keys** (in the settings, at elevenlabs.io/app/settings/api-keys).
2. Create a key and name it after what it's for, such as `frameAI`.
3. Restrict it:
   - Give it access to **Text to Speech** only, plus **Voices: read** if you want frameAI to list your voices and find a voice by its
     name. Leave everything else off.
   - Set a monthly **credit limit**, for example 20,000 characters. Then a key that leaks can't spend more than that.
4. Copy the key. It starts with `sk_`, and ElevenLabs shows it only once.

You can delete the key in the same place at any time. Anything using it stops working at once.

### On your own computer

In the frameAI folder (the library's root), make a file named `.env` with these lines:

```
ELEVENLABS_API_KEY=sk_your_key_here
ELEVENLABS_VOICE=the_voice_id
```

The second line is optional: without it, each film says which voice to use. git ignores `.env` files, so the key never ends up in a
commit. You can set `ELEVENLABS_API_KEY` in your shell instead.

Check the connection from the library's root:

```
.venv/bin/python core/tts/tts_elevenlabs.py --check
```

It says where it found the key, whether ElevenLabs accepts it, how many credits are left this month, and the default voice. It never
prints the key.

### In a Claude chat

1. **Let the sandbox reach ElevenLabs.** Allow the website `api.elevenlabs.io`, the same way as in step 2 of way 1 above, then start a
   new chat.
2. **Give Claude the key.** When Claude asks, paste the key into the chat. Claude saves it in the `.env` file in the sandbox's copy of
   frameAI and doesn't repeat it back. The key stays in that chat's history, so use the restricted key with a credit limit.
   Delete it in ElevenLabs when you no longer need it.

Each new chat has a new sandbox, so paste the key again in each chat where you want ElevenLabs. The connector (way 1) avoids this.

## 3. Make the audio yourself

With no connector and no setting changed:

1. Ask Claude for the narration to record. It gives you the text, each line as its own paragraph.
2. In ElevenLabs, open **Text to Speech**, paste the text, choose the voice, generate, listen, and download the MP3.
3. Attach the MP3 to the chat. frameAI cuts it into the film's lines.

Keep the paragraphs as Claude gave them: frameAI cuts at the pause between paragraphs. A recording of your own voice works the same
way: read the paragraphs with a short pause between them.

# For Claude: the commands

```
python core/tts/tts_sarvam.py lines.json voices_dir --voice narrator_man  Sarvam AI on the user's own computer (--save, --check, --voices)
python core/tts/voice_from_audio.py lines.json voices_dir <saved file>  Sarvam AI in a chat: frameai_hindi_voice's answer, as Claude saved it (don't read it)
python core/tts/voice_from_audio.py --check                             can ElevenLabs be reached from here? (free: run it first)
python core/tts/voice_from_audio.py --text lines.json                   the narration to have spoken, each line its own paragraph
python core/tts/voice_from_audio.py lines.json voices_dir "<link>"      the connector's take: downloaded, then cut into lines
python core/tts/voice_from_audio.py lines.json voices_dir take.mp3      the same from a file (an upload, a recording)
python core/tts/voice_from_audio.py lines.json voices_dir a.mp3 b.mp3   one file per line, in order
python core/tts/tts_elevenlabs.py lines.json voices_dir                 with an API key: makes each line itself
python core/tts/tts_elevenlabs.py lines.json voices_dir --voice ID      a voice for every line (or a line's own "voice")
python core/tts/tts_elevenlabs.py lines.json voices_dir --context       carries one tone across the lines
python core/tts/tts_elevenlabs.py --voices [words]                      the account's voices
```

All of them write the same files as the built-in voice: `<id>.wav`, `dur.json`, and `words.json` (each word's start and end, for
subtitles: ElevenLabs' own timing with a key, estimated for Sarvam AI and from a recording).

- With a key, `--model eleven_multilingual_v2` (the default) or `eleven_v4` gives the most natural delivery. `eleven_flash_v2_5`
  costs half as much, with a flatter delivery.
- A line's `"say"` is the text actually spoken, when it differs from what the subtitle shows (numbers or short forms written out).
- `voice_from_audio.py` prints where it cut and how long each line is. It flags a line spoken much faster or slower than the rest,
  and a cut between two lines spoken with no pause: listen to those.

# When something goes wrong

| Sarvam AI | What to do |
|---|---|
| frameAI isn't in the chat's connectors | Add it with the link above. If it's listed, turn it on there. If you still can't see it, start a new chat. |
| frameAI is on, but Claude has no Hindi voice tool | Under **Customize → Connectors → frameAI**, press **Disconnect**, then **Connect**, and start a new chat. |
| you saved the key on fps.video, but Claude says it isn't there | It's saved under another mobile number. The easiest fix: paste a key in the chat. Or on fps.video: sign out (under **Profile**), sign in with the number frameAI is connected with, and save a key there. |
| "Sarvam doesn't accept this key" | Create a new key at Sarvam, copy it right away, and paste it in the chat. |
| the Sarvam credit has run out | Add credit at [indus.sarvam.ai/billing](https://indus.sarvam.ai/billing), or pick another voice for this film. |
| some lines have no audio yet | Claude asks for just those lines again. |

| ElevenLabs | What to do |
|---|---|
| "my sandbox can't download from ElevenLabs" (403, host not allowed) | Download the take from its player and attach it to the chat: it's already paid for, so don't have it made again. For the next film, allow `elevenlabsusercontent.com` (way 1, step 2). |
| the chat won't take the audio file | Claude's help pages list only documents and images as files a chat accepts. Allow the website instead (way 1, step 2). On Claude's Free plan, which can't, use Sarvam AI for Hindi or the free voice. |
| the take's link has expired | Links last about two hours. Ask Claude to fetch that generation again, not to make it again. |
| a line is flagged, or a cut fell where two lines ran together | Listen to it. If a word is clipped, have the narration made again with each line as its own paragraph. |
| no ElevenLabs API key | Add `ELEVENLABS_API_KEY` to `.env`, or paste the key in the chat. |
| ElevenLabs refused the API key | Copy the key again, whole. Check it wasn't deleted. |
| the API key isn't allowed to … | Edit the key in ElevenLabs: give it *Text to Speech*, and *Voices: read* for voice names and lists. |
| no ElevenLabs credits left | Add credits, raise the key's own limit, or wait for the monthly reset. |
| refused the request as unusual activity | ElevenLabs limits free accounts on cloud networks. Use a paid plan, or make the film on your own computer. |
| ElevenLabs has no such voice | List the voices with `--voices`. Add a Voice Library voice to *My voices* first. |
| this computer's network doesn't let it reach … | In a chat, allow `api.elevenlabs.io` (way 1, step 2, with that website), then use a new chat. |

# Another voice service

Any voice service, or a recording, works through `voice_from_audio.py`: make the narration there from the `--text` output and give
frameAI the file. To build a service in, add a script in `core/tts/` that reads the same `lines.json` and writes `<id>.wav` (24 kHz
mono) and `dur.json` into the folder it's given. The rest of frameAI only needs those files.
