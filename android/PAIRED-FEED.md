# A feed only the app can read

Some apps here read a payload that is public to fetch and useless to read: the site serves it,
and the app is the only thing that can open it. tindak does this, and this is the pattern to
copy when a list has to reach one phone and nothing else.

## The shape

- The payload is one file on the site: `pages-base/feed/index.txt` in tindak, published as
  `https://vanipy.com/tindak/feed/index.txt`. One line, `IFW1.<payload>`, and nothing else.
- Before the first publish the file holds `IFW0.awaiting-pairing`, which the app reads as "your
  list has not been published yet" rather than as a failure.
- Nothing under `feed/` renders in a browser. No gate page, no passphrase form, no page saying
  the content is encrypted: `feed/` holds the ciphertext file, and a browser asking for it gets
  plain text it cannot use.
- The plaintext feed and the private key never come near the repository.

## Pairing

1. The app makes its own P-256 keypair on the phone, on first run, and keeps the private half in
   its own preferences as PKCS8, base64url. It never leaves the phone.
2. The app shows the public half (base64url of the X.509 SubjectPublicKeyInfo) with a Copy
   button. That string is not secret; it is the thing that gets pasted to whoever publishes.
3. The publisher encrypts the feed to that public key, so the phone opens it with no passphrase
   typed and no key sent anywhere.
4. Re-pairing replaces the key and resets the cache, so the app reads as unpaired until a payload
   decrypts again. The feed URL and the key are the only state the app keeps.

## The crypto

ECIES over P-256, byte-compatible between the app and the publisher:

- an ephemeral P-256 keypair per publish, ECDH against the phone's public key
- HKDF-SHA256 with a salt of 32 zero bytes and info `instinct-widget-feed-v1`, 32-byte key
- AES-256-GCM, 12-byte nonce, 128-bit tag
- payload = base64url( ephemeral uncompressed point (65 bytes) || nonce (12) || ciphertext+tag )

tindak's `app/src/main/java/com/vanipy/tindak/Crypto.java` and `tools/encrypt_feed.py` are the two
halves of that format and both are small enough to copy. One format, not a second one invented
beside it.

## The publisher

Two scripts in `tools/`, and they are the only things that write the payload:

- `encrypt_feed.py PUBKEY_B64URL < feed.json` reads the plaintext on stdin, stamps a fresh
  `generated_at` in UTC (so a phone can reject a stale or replayed feed), encrypts it and prints
  `IFW1.<payload>`.
- `publish_feed.py` writes that one line to `feed/index.txt`. `--check` reads the committed file
  instead of writing it, and fails on anything that is not exactly one payload: a second payload,
  plaintext, or bytes appended after it. The deploy workflow runs `--check` before it publishes,
  so a plaintext feed committed by mistake stops the deploy.

The app keeps the last decrypted copy, so the list still opens with no network. A body larger
than 4 MiB is refused rather than parsed.
