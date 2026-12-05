# Photo candidates that were never used (reviewed 2026-12-05, OCI session)

Source: the 360 untracked `img/p/x/pNN-<hub>-NNN.webp` files from the PC (now `/var/lib/orca-sdlc/nihontabi-data/extra/untracked-imgs/`), records in `hubs/<hub>/photos*.json` (`f` file, `a` author, `l` licence, `p` page URL, `t` title, `s` source). All 360 have author + free licence (CC BY-SA 4.0 109, CC BY-SA 3.0 72, CC0 41, Public domain 38, CC BY 3.0 25, CC BY 4.0 25, CC BY 2.5 20, CC BY-SA 2.0 16, ...), but none is referenced by the site's data.

## Why they were not used (evidence, not a record)
No review log exists. Facts: the images were downloaded 2026-11-29 to 2026-12-01, the same days as the commits that added photos, whose messages all say "reviewed" (e.g. `4b93756`: 9 photos from an Openverse file with 366 entries). A sample and the full screening below show most candidates do not depict the stop. Some good ones were also left unused, so a strict or incomplete review is likely; this cannot be proven.

## Screening result (thumbnails + file titles, by the assistant; NOT verified on site)
Of the 281 stops these images are attached to: 81 already have a photo, 96 are no longer in the live modules (old/renamed names), 104 are still in the live modules without a photo (133 images; okinawa 79 stops, sapporo 18, fukuoka 3, sendai 2, osaka 1, nagoya 1). Many of those 104 are transit/meal/shop lines that the site's counting rule does not count as needing a photo.
- Matches the place (8 stops, 12 images incl. alternates): see table. Attribution (credit page via `scripts/build_credits.py`) is required for every licence except CC0 / Public domain.
- Relevant but not exact (17 images): #2 crater lake "Miike" (identity vs Onami-ike unclear), #11 Gyokusendo cave entrance (same park as the habu show), #23 Minna ferry, #27/#28 Nago cityscape, #31-#33 Neo Park collage, #36 Tomb of Iha Fuyu (Urasoe), #43 park pond (Onoyama?), #44 seafood stalls (Makishi market), #60 Kokusai-dori building, #68 Hatoma ferry, #74 Asato station, #81 Itoman fish centre sign, #118 Kida Kinjiro painting (public domain, the museum's artist), #119 Royce' chocolate product, #121 Hiraoka Park cherry trees (stop is a transit leg), #128 Yukara craft hall.
- Rejected (about 100): wrong place or subject (a town office for a castle, Shibuya "Blue Cave" lights, a sea cucumber, Croatian blue cave, Kyoto subway entrance), maps, satellite and historic images, ukiyo-e prints, buses/trains/ferry tickets, the same photo reused for several stops.

| stop (hub) | image | licence | author | source |
|---|---|---|---|---|
| Ie Port, Ie island (okinawa) | p16-okinawa-081.webp | CC BY 3.0 | Snap55 | commons File:Ie_Port.jpg |
| Motobu Port, ferry (okinawa) | p16-okinawa-080.webp (alt p19-okinawa-0228) | CC BY-SA 4.0 (alt 3.0) | Kugel~commonswiki (alt Si-take.) | commons File:Ferry_Gusuku_at_Motobu_Port_202604.jpg |
| Ashibinaa outlet mall (okinawa) | p16-okinawa-197.webp (alt p19-okinawa-0345) | CC0 (alt CC BY 2.5) | Naha Mama Pavilionz (alt 663highland) | commons |
| Aka Port (okinawa) | p17-okinawa-176.webp | CC BY 3.0 | Snap55 | commons File:Aka_port.JPG |
| Gushikawa castle ruins, Kume (okinawa) | p18-okinawa-057.webp (alt p19-okinawa-0049) | CC0 | Kiken68 | commons |
| Crawford Park / Mikasa railway memorial hall (sapporo) | p21-sapporo-277.webp | CC BY-SA 3.0 | 100yen | commons File:Mikasa_railroad_memorial_hall.JPG |
| Kokusai-dori at dusk (okinawa) | p17-okinawa-004.webp | CC BY 3.0 | Hiroki Ogawa | commons |
| Kokusai-dori street (okinawa) | p19-okinawa-0088.webp (also p19-okinawa-0002) | CC BY 2.5 | 663highland | commons curid=15142037 |

## How a photo gets onto the site
Copy the file to `img/p/x/` and add `{f, a, l, p}` under the exact stop name in `data/hub_<hub>.json` `photos`; run `scripts/build_credits.py` (credits page) and `scripts/stamp_data.mjs`; check with `nt-check`; look at it with `nt-preview`; deploy only on the owner's go. Before using any "maybe" image, the owner should look at it. The real gap is far larger (about 225 sight-like stops), so these candidates close only a few percent of it.
