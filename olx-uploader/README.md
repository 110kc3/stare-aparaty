# OLX ad filler

A Chrome extension that fills the OLX ad form from a local folder. It fills the title, category, photos, description and price. You set the condition, location and delivery, check any fee, and publish each ad yourself. The extension never presses the publish button and does not read your password.

## Why not the OLX API

The [Partner API](https://developer.olx.pl/articles/getting-access-to-api) needs an app approved by OLX, and the form asks for a company name and a tax ID. The owner sells privately without a NIP. Checked on 2026-12-25.

## Ads folder

Keep this folder outside the repository, because the repository is public.

```text
olx-ads/
  ads.json
  photos/
    L20-1.jpg
    L20-2.jpg
```

`ads.json` is a list of ads:

```json
[
  {
    "id": "L20",
    "title": "Obiektyw Tamron BBAR Multi C 28mm f/2.8 + futerał",
    "description": "…",
    "price": 179,
    "category": "Obiektywy"
  }
]
```

- Photo names are `<id>-<number>`. Number 1 is the main photo.
- `category` is the last level under Elektronika > Fotografia, for example `Obiektywy` or `Aparaty analogowe`.
- Text in square brackets marks a missing fact. An ad with such text cannot be opened.

Check the folder:

```bash
node olx-uploader/check-ads.js ~/olx-ads
```

## Install

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Choose Load unpacked and select `olx-uploader/extension`.

## Use

1. Log in to OLX in the same Chrome profile.
2. Click the extension icon. Choose the ads folder.
3. Click Open form on an ad.
4. Click Fill this form in the panel on the OLX page.
5. Check every field, then publish.
6. Go back to the list and click Mark published.

After a change in the folder, choose it again. Published marks are kept.

## Limits

Checked on 2026-12-25 in the OLX form code: title 16–70 characters, 8 photos in the photography categories, 5 MB for each photo. The API documentation gives 80–9000 characters for the description.

The selectors in `fill-form.js` come from the published OLX form code. The flow was tested in Chromium on a React copy of the form, not on the live form, because OLX refuses automated browsers. If OLX changes the form, the panel names each field that must be filled by hand.

The [OLX terms](https://pomoc.olx.pl/olxplhelp/s/article/aktualny-regulamin-V32-olx) allow one private account for each person and one ad for each item in free categories. Ads over the free limit of a category cost money.
