<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Banner: Global Wind Forecaster, coloured wind streams flowing around a globe"/>
</p>

<p align="center">
  <a href="https://www.kaggle.com/code/azizulabedinazmi/global-wind-forecaster"><img src="assets/badges/kaggle.svg" alt="Kaggle notebook"/></a>
  <a href="Global-Wind-Forecaster-Paper.pdf"><img src="assets/badges/paper_pdf.svg" alt="Paper PDF (two-column)"/></a>
  <a href="https://www.python.org/"><img src="assets/badges/python.svg" alt="Python"/></a>
  <a href="https://github.com/jax-ml/jax"><img src="assets/badges/jax.svg" alt="JAX"/></a>
  <a href="LICENSE"><img src="assets/badges/license.svg" alt="MIT licence"/></a>
  <a href="https://orcid.org/0009-0003-5269-6900"><img src="assets/badges/orcid.svg" alt="ORCID 0009-0003-5269-6900"/></a>
</p>

**Google DeepMind gives away a small AI that forecasts ten days of wind for the whole planet in about a minute. I ran it from every Saturday
of 2022 and compared it with the wind that really blew. It is worth trusting for 8 days. In the tropics, where I had predicted it would fail
first, it was still useful when I stopped at day 10.**

<p align="center">
  <a href="https://global-wind-forecaster.vercel.app"><b>Spin the globe</b></a> ·
  <a href="https://www.kaggle.com/code/azizulabedinazmi/global-wind-forecaster"><b>Run the notebook</b></a> ·
  <a href="Global-Wind-Forecaster-Paper.pdf"><b>Read the paper</b></a>
</p>

<p align="center">
  <img src="figures/globe.gif" width="86%" alt="Two spinning globes: the AI's ten-day wind forecast from 1 January 2022 beside the wind that really blew"/>
</p>

## What I found

"Useful" means better than quoting the average wind for that place, date and hour. The error is the vector RMSE of the wind 10 m above the
ground, over 52 forecasts, in m/s.

| | Day 1 | Day 5 | Day 10 | Useful for |
|---|---|---|---|---|
| Wind stays as it is | 6.23 | 7.70 | 7.93 | half a day |
| Average for the date | 5.63 | 5.63 | 5.66 | |
| **GraphCast small** | **1.28** | **3.53** | 6.37 | **8 days** (7.75 to 8.25) |
| GraphCast small + free correction | 1.28 | 3.44 | **5.37** | at least 10 days |

- **After a week the wind is in the wrong place.** The forecast still looks like weather, but its match with reality drops from a correlation
  of 0.97 on day 1 to 0.32 on day 10.
- **Storms fade.** By day 10, 40% of the area with 15 m/s or more is missing.
- **A better score can be a worse forecast.** Pulling the forecast towards the average cuts the day-10 error by 16%. It also wipes out 99.9% of
  the strong wind. The error score alone would never tell you.
- **The butterfly over Dhaka.** I warmed the air there by 0.1 °C and ran it again. The change grew about 13-fold in nine days and still reached only
  0.3% of the forecast's own error. Rounding the numbers to 16 bits, as the usual demo does, changed the wind by 20% of it.

I fixed six hypotheses and their pass rules before scoring anything ([RESEARCH_PLAN.md](RESEARCH_PLAN.md)). Five passed, one of them by a hair,
and one failed: I had the tropics backwards. All six are in the paper as they came out.

<p align="center">
  <img src="figures/fig_error.png" width="92%" alt="Error of the wind forecast against lead time for the whole planet, the tropics and the north"/>
</p>
<p align="center">
  <img src="figures/fig_horizon.png" width="66%" alt="World map of the number of days for which the forecast beats the average"/>
</p>

## The app

Drag the line across the globe: the AI's forecast is on one side and the real wind on the other. Follow four storms of 2022 (Eunice, Nanmadol,
Ian and Sitrang), see how many days to trust the forecast where you live, watch the butterfly over Dhaka, or open **Live** for today's AI
wind forecast at any place. **[Open the app](https://global-wind-forecaster.vercel.app)**. It works on a phone too, and there is a copy on
[Hugging Face](https://huggingface.co/spaces/azizulabedinazmi/global-wind-forecaster).

The Live view asks the [Open-Meteo](https://open-meteo.com) API for ECMWF's AIFS forecast, a larger model than the one tested here. The place you
pick is sent to Open-Meteo. This is research, not a warning service: in a storm, listen to your national weather service.

## Run it yourself

The whole study is **one notebook**, [`global-wind-forecaster.ipynb`](global-wind-forecaster.ipynb): data checks, the model, all 106 forecasts,
statistics, figures, the app's data and every number in the paper. Only the app's web page lives outside it.

1. Open it [on Kaggle](https://www.kaggle.com/code/azizulabedinazmi/global-wind-forecaster) and press **Copy & Edit**. The
   [finished forecasts](https://www.kaggle.com/datasets/azizulabedinazmi/global-wind-forecaster-runs) are already attached.
2. Turn the internet on. With a GPU it also makes one forecast live; without one it skips that step.
3. Run all cells. It takes a few minutes.

To make all the forecasts yourself, remove the dataset. On Kaggle's free T4 that took 1 hour 46 minutes and read about 60 GB of public weather data.

**If you build on GraphCast small, check your grid.** WeatherBench 2 has a ready-made 1 degree ERA5, and it is not what the model was trained on. Take
every fourth point of the 0.25 degree grid instead. The notebook shows that this matches DeepMind's sample exactly.

| Folder | What is in it |
|---|---|
| [`figures/`](figures), [`results/`](results) | figures and all scores, written by the notebook |
| [`paper/`](paper) | LaTeX source of the paper and the [reference check](paper/references_check.md) |
| [`huggingface/`](huggingface) | the app |

## Limits

- One model and one year. The intervals show the spread between weeks of 2022, not between years.
- The forecasts start from ERA5, which also uses observations made after the start. A live forecast would lose skill sooner.
- There is no physics-based forecast beside it, so this does not say whether the small model beats a weather service.
- A 1 degree grid is about 100 km wide. It cannot hold the core of a hurricane.

## Cite

```bibtex
@misc{azmi2026tendaysofwind,
  author       = {Azmi, Azizul Abedin},
  title        = {Ten Days of Wind: How Far a Small Weather Model Can Be Trusted, and What It Leaves Out},
  year         = {2026},
  howpublished = {\url{https://github.com/azizulabedinazmi/Global-Wind-Forecaster}},
  note         = {Preprint. Author ORCID: 0009-0003-5269-6900},
  orcid        = {0009-0003-5269-6900}
}
```

## Licence and thanks

Code: MIT. Model: GraphCast small by Google DeepMind (code Apache 2.0, weights CC BY 4.0). Weather: ERA5, read through WeatherBench 2; contains
modified Copernicus Climate Change Service information, and neither the European Commission nor ECMWF is responsible for any use of it. Live wind:
[Open-Meteo.com](https://open-meteo.com) (CC BY 4.0). Coastlines: Natural Earth, public domain. Font: Chakra Petch (OFL).

How AI tools were used is stated in the paper.
