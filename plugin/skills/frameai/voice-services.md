# Your own voice service: ElevenLabs

frameAI's built-in voice, Kokoro (`core/tts/tts.py`), runs offline and costs nothing. It does well in English. In Hindi it can be
understood, but it sounds flat: it blurs aspirated consonants (ख comes out close to क) and stumbles on English words written in
Devanagari. For narration that sounds like a person, connect your own ElevenLabs account. frameAI then makes the voice lines with
`core/tts/tts_elevenlabs.py`, which takes the same script file as the built-in voice. Everything else about the film stays the same.

ElevenLabs speaks Hindi and Tamil with every current model. Its newer models (eleven_v3, eleven_v4) add many more languages: ElevenLabs'
models page lists them.

## What it costs

ElevenLabs charges by the character of text spoken. A minute of narration is about 900 characters. The free plan includes
10,000 characters a month on the quality models. That is enough to try it, but the free plan can't use voices from the Voice Library
through the API. ElevenLabs may also refuse free accounts that are used from cloud servers, and a Claude chat's sandbox is one.
For films you publish or sell, check ElevenLabs' plans and terms: its paid plans include commercial use.

frameAI keeps every line it has made. Running the film again doesn't pay for the same line twice. Only a line whose text, voice or
settings changed is made again.

## 1. Make an API key

1. Sign in at [elevenlabs.io](https://elevenlabs.io). Open **Developers → API keys** (in the settings, at elevenlabs.io/app/settings/api-keys).
2. Create a key and name it after what it's for, such as `frameAI`.
3. Restrict it:
   - Give it access to **Text to Speech** only, plus **Voices: read** if you want frameAI to list your voices and find a voice by its
     name. Leave everything else off.
   - Set a monthly **credit limit**, for example 20,000 characters. Then a key that leaks can't spend more than that.
4. Copy the key. It starts with `sk_`, and ElevenLabs shows it only once.

You can delete the key in the same place at any time. Anything using it stops working at once.

## 2. Pick a voice

- The default voices in **Voices** work on every plan and speak Hindi with the multilingual models, with a slight accent.
- For a native Hindi voice, open the **Voice Library**, filter by language (Hindi), listen to a few, and choose **Add to my voices**.
  This needs a paid plan.
- Copy the voice's ID from its menu (**Copy voice ID**). You can also just tell Claude the voice's name: frameAI looks it up if the key
  has *Voices: read*.

## 3a. Connect it on your own computer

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

## 3b. Connect it in a Claude chat

A Claude chat makes the film in a sandbox in the cloud. Two things are needed there:

1. **Let the sandbox reach ElevenLabs.** In Claude, open **Settings → Capabilities**. Under *Code execution and file creation*, keep
   network access on and add `api.elevenlabs.io` to the allowed domains (the additional domains field). Choosing *All domains* works
   too. On a Team or Enterprise plan, an admin sets this in the organization's settings. Then start a new chat, because a chat that
   was already open may still be blocked.
2. **Give Claude the key.** When Claude asks, paste the key into the chat. Claude saves it in the `.env` file in the sandbox's copy of
   frameAI and doesn't repeat it back. The key stays in that chat's history, so use the restricted key with a credit limit from step 1.
   Delete it in ElevenLabs when you no longer need it.

Each new chat has a new sandbox, so paste the key again in each chat where you want ElevenLabs.

## Using it

Before each new film, Claude asks how to make the narration: frameAI's free voice or your ElevenLabs key. Choose ElevenLabs and
say which voice, for example "my ElevenLabs key, the Hindi voice called …". If your request already says so, Claude doesn't need
to ask. Claude says in the plan that the narration uses ElevenLabs and which voice, and makes the lines once you agree.

For Claude, the commands are:

```
python core/tts/tts_elevenlabs.py lines.json voices_dir             same lines.json as tts.py; writes <id>.wav, dur.json, words.json
python core/tts/tts_elevenlabs.py lines.json voices_dir --voice ID  a voice for every line (or a line's own "voice")
python core/tts/tts_elevenlabs.py lines.json voices_dir --context   carries one tone across the lines
python core/tts/tts_elevenlabs.py --voices [words]                  the account's voices
```

- `--model eleven_multilingual_v2` (the default) or `eleven_v4` gives the most natural delivery. `eleven_flash_v2_5` costs half as
  much, with a flatter delivery.
- `words.json` gives each word's start and end, from ElevenLabs' own timing, for subtitles.
- A line's `"say"` is the text actually spoken, when it differs from what the subtitle shows (numbers or short forms written out).

## When something goes wrong

| The script says | What to do |
|---|---|
| no ElevenLabs API key | Add `ELEVENLABS_API_KEY` to `.env` (3a), or paste the key in the chat (3b). |
| ElevenLabs refused the API key | Copy the key again, whole. Check it wasn't deleted. |
| the API key isn't allowed to … | Edit the key in ElevenLabs: give it *Text to Speech*, and *Voices: read* for voice names and lists. |
| no ElevenLabs credits left | Add credits, raise the key's own limit, or wait for the monthly reset. |
| refused the request as unusual activity | ElevenLabs limits free accounts on cloud networks. Use a paid plan, or make the film on your own computer. |
| ElevenLabs has no such voice | List the voices with `--voices`. Add a Voice Library voice to *My voices* first. |
| this computer's network doesn't let it reach … | In a chat, allow `api.elevenlabs.io` in Claude's settings (3b), then use a new chat. |

## Another voice service

ElevenLabs is the one built in for now. Another service can be added the same way: a script in `core/tts/` that reads the same
`lines.json` and writes `<id>.wav` (24 kHz mono) and `dur.json` into the folder it's given. The rest of frameAI only needs those
files.
