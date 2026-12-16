# Illustration prompts

The eight illustrations on the game's decision cards are original images, generated with the built-in imagegen tool from the prompts below. Each image was generated separately, then all eight were checked side by side so they look like one set.

## The files

The images live in `public/art/` as WebP files, each **960 × 640 pixels** (a 3:2 landscape) and about 210–265 KB.

| File             | Subject                                                 |
| ---------------- | ------------------------------------------------------- |
| `industry.webp`  | a 1930s factory workshop with machine tools and workers |
| `transport.webp` | a 1930s steam locomotive and railway freight yard       |
| `navy.webp`      | a 1930s naval cruiser at a dockyard                     |
| `aviation.webp`  | 1930s propeller aircraft and crews on a grass airfield  |
| `army.webp`      | 1930s army personnel training with field equipment      |
| `public.webp`    | an orderly 1930s public meeting in a town square        |
| `diplomacy.webp` | 1930s diplomats around a conference table with papers   |
| `trade.webp`     | a 1930s inland market and merchants exchanging goods    |

## The prompt

Every image used the same prompt, with only the subject changed. Replace `SUBJECT` with a subject from the table above:

> Use case: historical-scene. Asset type: wide landscape illustration for a readable historical strategy classroom game action card. Subject: SUBJECT. Style: beautifully composed engraved editorial illustration with etched linework and subtle gouache, period 1937 atmosphere, restrained parchment gold and ivory highlights, deep charcoal navy and muted teal shadows. Composition: single cohesive landscape scene, 3:2 ratio, no frames, clear silhouette focal subject at center, readable at small card size, textured paper. No text, letters, labels, flags, logos, propaganda symbols, modern equipment or graphic violence. This is one of eight visually coordinated game illustrations.

For example, the full prompt for `industry.webp` reads "… Subject: a 1930s factory workshop with machine tools and workers. Style: …".

## Replacing or adding an image

1. Generate the new image with the prompt above, changing only the subject.
2. Put it next to the existing images and check that it matches their colours and style.
3. Resize it to 960 × 640 pixels and save it as WebP (any image editor or an online converter can do this). Aim for a similar file size to the others, so the game still loads quickly on phones.
4. Save it in `public/art/`. To replace an image, use exactly the same file name. A new file name also needs a code change before the game uses it.
5. Add or update its row in the table above.
