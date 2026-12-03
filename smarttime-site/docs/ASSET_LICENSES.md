# Asset licences: Smarttime.lk landing page

Everything in `public/` is listed here. Nothing is hotlinked; all files are served from this site.

## Footage (Pexels License: free for commercial use, modification allowed)

Every clip was downloaded at 4K or 1440p from the Pexels original, then:
- graded lightly
- cut into a seamless loop
- encoded by `scripts/encode-footage.sh`

Posters are frames of the same footage.

| Files (`public/videos`, `public/posters`) | Used in | Pexels video | Author | Source resolution |
|---|---|---|---|---|
| `hero-*` | Hero | [4281239](https://www.pexels.com/video/4281239/), warehouse team from above | Tiger Lily | 3840×2160 |
| `seller-*` | About, How it works step 1 | [7287924](https://www.pexels.com/video/7287924/), home seller packing orders | Kampus Production | 3840×2160 |
| `warehouse-*` | How it works step 2 | [4284181](https://www.pexels.com/video/4284181/), warehouse aisle from above | Tiger Lily | 2560×1440 |
| `dispatch-*` | How it works step 3 | [5044419](https://www.pexels.com/video/5044419/), courier checking orders on a tablet | Artem Podrez | 3840×2160 |
| `delivery-*` | How it works step 4 | [6868113](https://www.pexels.com/video/6868113/), courier delivering from a van | Kindel Media | 3840×2160 |
| `deals-*` | Deals band | [5644312](https://www.pexels.com/video/5644312/), shopping bags | Kaboompics | 4096×2160 |
| `cta-*` | Final call to action | [35570661](https://www.pexels.com/video/35570661/), aerial logistics park | Altaf Shah | 3840×2160 |

Pexels License summary (https://www.pexels.com/license/, checked 3 Dec 2026):
- **Allowed:** free use, including commercial; attribution not required (credited here anyway); modification allowed.
- **Not allowed:** selling unaltered copies, redistributing them as stock, or implying that a person or brand shown endorses you.
- **Third-party brands:** clips with readable third-party brands were rejected, such as an Amazon-branded box, a "kind" branded box, and a phone showing another app's interface.

**People in footage:** several clips show people (couriers, warehouse staff, a home seller). Pexels allows this use. They must not be presented as Smarttime staff or customers, and the page does not caption them as such.

## Product photos (store + seller redesign)

All 19 product photos are Pexels photos, found through Brave on pexels.com and resized to WebP at 1200 px and 600 px (`public/products/<slug>.webp`, `<slug>-sm.webp`). They illustrate **sample products** only; they are not photos of real Smarttime stock.

| File | Pexels photo | Photographer | Licence |
|---|---|---|---|
| `earbuds.webp` | https://www.pexels.com/photo/33797659/ | Andrey Matveev | Pexels License |
| `smartwatch.webp` | https://www.pexels.com/photo/13007642/ | pratik prasad | Pexels License |
| `phone-holder.webp` | https://www.pexels.com/photo/13536013/ | Abdulvahap Demir | Pexels License |
| `car-vacuum.webp` | https://www.pexels.com/photo/5233285/ | Khunkorn Laowisit | Pexels License |
| `cctv.webp` | https://www.pexels.com/photo/96612/ | AS Photography | Pexels License |
| `kettle.webp` | https://www.pexels.com/photo/10965749/ | Engin Akyurt | Pexels License |
| `blender.webp` | https://www.pexels.com/photo/17890636/ | Lisa Fotios | Pexels License |
| `table-fan.webp` | https://www.pexels.com/photo/8102643/ | cottonbro studio | Pexels License |
| `linen-shirt.webp` | https://www.pexels.com/photo/22441297/ | dayong tien | Pexels License |
| `perfume.webp` | https://www.pexels.com/photo/4735908/ | kaboompics | Pexels License |
| `serum.webp` | https://www.pexels.com/photo/8101534/ | Polina | Pexels License |
| `canvas-backpack.webp` | https://www.pexels.com/photo/15059375/ | Collab Media | Pexels License |
| `clay-pot.webp` | https://www.pexels.com/photo/17962521/ | Gül Işık | Pexels License |
| `wooden-animals.webp` | https://www.pexels.com/photo/3661287/ | cottonbro studio | Pexels License |
| `drone.webp` | https://www.pexels.com/photo/1336211/ | Pok Rie | Pexels License |
| `tool-kit.webp` | https://www.pexels.com/photo/9607049/ | Anastasia Shuraeva | Pexels License |
| `kids-set.webp` | https://www.pexels.com/photo/5693888/ | Đặng Thanh Tú | Pexels License |
| `speaker.webp` | https://www.pexels.com/photo/374110/ | Burst | Pexels License |
| `sunglasses.webp` | https://www.pexels.com/photo/27353350/ | GlassesShop GS | Pexels License |

Rejected for visible third-party brands: a Hikvision-branded camera, JBL and Bose speakers, designer perfume bottles with readable labels, and sunglasses with a "goodr" logo.

## Brand

| File | Source | Status |
|---|---|---|
| `public/brand/smarttime-logo.png`, `mark.png`, `logo-sm.png`, `src/app/icon.png` | Cut out from the official logo at https://smarttime.lk/images/logonew.png | The client's own brand. Replace with original vector files if available. |
| `public/og.jpg` | Screenshot of this page's hero (contains a frame of Pexels 4281239) | Own design + Pexels License |

## Fonts and libraries

| Item | Licence |
|---|---|
| Poppins (Google Fonts, self-hosted by `next/font`): the same family smarttime.lk uses | SIL Open Font License 1.1 |
| next, react, react-dom | MIT |
| gsap + ScrollTrigger | GSAP Standard "no charge" licence (free for commercial use) |

## Reference

https://fochant.lk was used as the **structural reference only**: section order, the floating pill navigation and the dark-hero / light-content rhythm. No code, text, images, video or branding was copied. Its hero video is a Vimeo embed and was not downloaded.
