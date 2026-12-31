# OLX ad filler

A Chrome extension that fills the OLX ad form from a local folder. **List on OLX** fills the form and publishes the ad. **Open form** only fills the form, and you publish it yourself. The extension does not read your password.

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
- `condition` is optional: `used` (Używane, the default), `damaged` (Uszkodzone) or `new` (Nowe).
- `parcelSize` is optional: `S`, `M` or `L`. It replaces the default size for this ad.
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
3. Click **List on OLX** on an ad. Keep the new tab open and visible until it finishes.
4. If the panel says **Not published**, correct the named fields in that tab and publish the ad yourself.

To publish yourself, click **Open form**, then **Fill this form** in the panel.

The list marks an ad as published when OLX opens the page after the form. Use **Mark published** for ads that you added in another way.

After a change in the folder, choose it again. Published marks are kept.

## Automatic mode

**List on OLX** runs these steps: title, first screen, category, photos, description, price, negotiable price, condition, auto-extend, location, contact, delivery and publish. It publishes only when every step succeeds and the title, description and price still match `ads.json`. It sends each form once.

- The location stays as OLX fills it. The location in the settings is used only when the field is empty.
- If OLX asks about an unfinished ad, the extension waits for your answer. It does not delete the unfinished ad.
- After **List on OLX**, the tab closes about 5 seconds after OLX leaves the last step. It stays open if the page reports a problem. Tabs from **Open form** stay open.
- An ad with an open form tab cannot be opened a second time.

## Negotiable price

Each ad in the list has the checkbox **Do negocjacji**. The setting **Negotiable price by default** applies to ads without their own choice. `negotiable: true` or `false` in `ads.json` also works. Your choice in the list wins and stays after you load the folder again.

## Payment page

Some categories cost money, for example Obiektywy. OLX then shows the page „Aktywuj ogłoszenie”. With the setting **Choose “Zapłać, jeśli sprzedasz”** (on by default) the extension presses „Wybierz i dodaj ogłoszenie (0 zł)”, which publishes the ad. OLX takes a commission after a sale. On 2026-12-31 this was 4%, maximum 50 zł.

OLX can open this page with a package of several ads selected. The extension then chooses 1 under „Liczba ogłoszeń”, so that the 0 zł button appears. It does this only when the page shows the title of the ad.

The extension presses the button only when all of these are true:

- The form in this tab was opened from the ad list.
- The page shows the title of that ad.
- The button shows exactly 0 zł.
- The button is in the „Zapłać, jeśli sprzedasz” box.

It presses the button once for each opened form. In other cases it changes nothing.

The setting **Choose “Nie promuj”** (on by default) presses „Nie promuj” or „Dodaj bez promowania” once. It then confirms „Tak, rezygnuję” in the window „Rezygnujesz z promowania?”. It does not press a button that shows a price above 0 zł.

## Auto-extend

The ad list page has the setting **Auto-extend every 30 days** (autoprzedłużanie). It is on by default. OLX ads expire after 30 days without it. In a paid category, check after 30 days whether OLX asks for a fee.

## Delivery settings

The ad list page has the delivery settings: on or off, the default parcel size (`M`) and the carriers to leave on (only `InPost Paczkomat`). The extension turns the other carriers off. It never turns on an option that makes the seller pay for the delivery.

OLX loads the delivery section from separate code that is not public. The extension therefore finds the switch, sizes and carriers by their visible labels. If a label does not match, it reports this and changes nothing for that part. **Copy details for Claude** in the panel copies the step results, the condition field and the labels and states of the delivery section, so that the match can be corrected.

## Limits

Checked on 2026-12-25 in the OLX form code: title 16–70 characters, 8 photos in the photography categories, 5 MB for each photo. The API documentation gives 80–9000 characters for the description.

The selectors in `fill-form.js` come from the published OLX form code. The owner tested version 0.1.0 on the live form on 2026-12-31: title, photos and price worked. Version 0.2.0 adds the first screen, the desktop description field and delivery. Version 0.3.0 adds auto-extend. Version 0.4.0 adds the negotiable price and the payment page; the text of that page comes from the owner, not from the OLX code. Version 0.5.0 adds the automatic mode and „Nie promuj”. The live test on 2026-12-31 stopped at the condition and the carriers, and at the window „Rezygnujesz z promowania?”. Version 0.5.1 changes these three steps. In the next live test the form was published, and the payment page opened with 5 ads selected. Version 0.5.2 chooses 1 ad and closes the tab at the end. They were tested in Chromium on a React copy of the form, because OLX refuses automated browsers; the live test is pending. If OLX changes the form, the panel names each field that must be filled by hand.

The [OLX terms](https://pomoc.olx.pl/olxplhelp/s/article/aktualny-regulamin-V32-olx) allow one private account for each person and one ad for each item in free categories. Ads over the free limit of a category cost money.
