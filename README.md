# Sampay

**[Can I hang my laundry today?](https://ninoredoble.github.io/sampay/)**

![A clothesline with one garment for each hour. A bedsheet says: Yes, until 2 pm.](public/og.jpg)

*Sampay* is what you do with wet laundry in the Philippines: hang it out and hope. Pick your town and this page gives you one answer from the live forecast. Each garment on the line is an hour of the day.

## How sure is it?

I checked the rain rule against a year of weather reports from four airports (Manila, Cebu, Davao, Clark), 4,444 checks of three hours on the line. `npm run backtest` repeats it.

| What the rule saw | Rained, same-day forecast | Rained, day-old forecast |
|---|---|---|
| No rain expected | 1.4% | 4.4% |
| Some chance | 8.5% | 18.6% |
| Good chance | 41.9% | 45.7% |
| Any day, without checking | 13.7% | 13.7% |

The same-day figures use the newest forecast before each hour, so they are the best case. Day-old rain percentages aren't archived, so that column relies on the five models alone. I set the rule's limits using this same year of data.

Drying times are an estimate and haven't been tested against real laundry yet.

## How it works

- `src/weather.ts` fetches the forecast from Open-Meteo in the visitor's browser and grades each hour's rain risk from a combined rain chance and five weather models. Hours with missing data are dropped, never counted as dry.
- `src/dry.ts` works out drying time with a heat balance: sun and warm air heat the wet cloth, and evaporation cools it.
- `src/decide.ts` turns both into one answer: yes, wait, stay close, or no. A test runs thousands of weather patterns to check it never says yes to clothes that would still be damp or rained on in the forecast.
- `src/scene.ts` draws the yard as SVG. The clothes lean with the forecast wind.

There is no server and no tracking. Your town is saved only in your browser.

## Run it

Needs Node 22.6 or newer.

```bash
npm install
npm run dev
npm test
npm run build
```

## Credits

Weather data by [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Town names from GeoNames. Airport reports from the Iowa Environmental Mesonet. Lettering in Shrikhand by Jonny Pinhorn and Schibsted Grotesk by Bakken & Bæck, both under the SIL Open Font License. Code is MIT.
