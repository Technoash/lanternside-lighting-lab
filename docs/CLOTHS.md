# Cloths
`src/clothes/cloths.ts` has one row for each cloth. The shader (`weave.wgsl.ts`) draws threads from it; `tools/clothes` takes thickness and stiffness from it.

- **Threads a centimetre and weight** are usual trade figures. Weights checked against sellers' sheets: oxford 140 to 180 g/m², poplin 100 to 140, wide-wale corduroy 280 to 295, loop-back sweatshirt cloth 200 to 450. Thread counts and thickness are from general knowledge of these cloths; no mill sheet was found that states them, so take them as good to about a fifth.
- **What officers wear** (duty, drill, softshell, ballistic, serge) is from general knowledge of such cloths, not from a mill's sheet.
- **White across**: oxford and chambray are dyed along the length and white across; denim is blue along, white across.
- **Shine, hair, light through, creasing, stiffness** are set by eye, 0 to 1.

How cloth folds on a moving body: see "Folds" below.

## Folds
- Trousers, seen from behind, standing leg: one curved crease under the seat, then two or three long slanting ones from the fork to the outside of the knee. The leg below hangs in one or two straight pipes.
- The bent leg: three to five short creases stacked behind the knee, flat again over the shin; the seat above is smooth and tight.
- An elastic waist gathers in small even pleats that die out within a hand's width.
- The hem breaks once over the shoe in front and hangs clear behind.
- Thick matt cotton: folds are broad and soft shaded, never sharp and shiny. Shine shows only at a very low angle.
- Light white cotton: folds are pale grey, not dark; light comes through single layers and leaves double ones (hems, seams, pockets) darker.
- A sweatshirt bags over its waistband, all round, and its sleeves stack above the cuff.

## A loose hem over a raised thigh
- The trunk and the hips meet over the whole belly in the bake, 38 cm from top to bottom. Over 12 cm it was a sharp crease straight across.
- The push off the thigh is asked of a smooth ring round the hips, not of the cloth's own points (`overThighs` in `people.wgsl.ts`), so folds are kept and the hem is one line.
- Cloth that lies on a thigh may slide and lift, but does not swing into it.

## Light through thin cotton
Linen, poplin, chambray and gauze have a roughness of their own (0.98856, the next step an eight-bit number has beside cloth's 0.98). From it the light pass knows that some sun comes through where the cloth faces away from it.

## Cloth on somebody who runs
- The upscaler asks of each pixel whether what is there was hidden a frame ago, and took every point for one that stood still. Somebody who keeps pace with the camera then seemed 20 cm too near, lost their past in every frame and came out in steps. The test now asks how the pixel really moved (`own` in `fsr3.wgsl.ts`).
- Skin, cloth and hair that move on the screen get their light rays every frame, and a light memory half as long (`alive` in `passes.wgsl.ts`). It knows them by their roughness: change one there and it has to change here.
- A sleeve's cloth follows the arm's bones all the way up to 8 cm from the seam. With a share of the trunk's in it, a tongue of it stayed behind under a raised arm.

## What is carried
Bags, the hood and the backpack are not in any file: `bag.ts` makes them from the top they are worn over. A tight strap is the convex outline of a slanting slice through it. Each corner goes along with the net of the cloth under it, never with an arm.

## Older clothes
`again.ts` measures the red dress, the ribbed crop and the running set round the body when they are loaded, so the same shader draws threads on them. `?plaintop` shows them as they were.
