# Research plan

Written on 2026-12-23, before any forecast in this project was run or scored. Changes after that date are listed at the end, with the reason.

## Question

Google DeepMind published GraphCast with trained weights, including a small 1 degree version that runs on one consumer GPU. The usual
demo runs one forecast from 1 January 2022 and shows that the error grows. One forecast cannot say how long the wind stays predictable,
where, or in which season. So:

1. For how many days is the free, small GraphCast better at 10 m wind than simply quoting the average for the date?
2. What goes wrong as the forecast gets longer: do the winds move to the wrong place, or do they also fade?
3. Can a correction that costs nothing to compute make the late forecast better?
4. Does a tiny change in the starting weather grow the way it does in the real atmosphere?

Nothing is trained here. The weights are DeepMind's.

## Data

- **Model**: `GraphCast_small`, 1 degree, 13 pressure levels, trained on ERA5 from 1979 to 2015.
- **Weather**: ERA5 from the public WeatherBench 2 archive. The way the archive is brought to 1 degree must match DeepMind's own sample
  file; the notebook checks this first.
- **Climatology**: WeatherBench 2, 1990 to 2019, by day of year and hour, 0.25 degrees, every fourth point (see Changes).
- **Test starts**: every Saturday of 2022 at 06 UTC, 1 January to 24 December, 52 forecasts of 40 steps (10 days).
- **Tuning starts**: every second Saturday of 2021 at 06 UTC, 26 forecasts. Used only to fit the correction in H5.
- Both years are outside the training years.

## Scores

Vector RMSE of the 10 m wind, `sqrt(mean((u - u_true)^2 + (v - v_true)^2))`, weighted by grid-cell area. Squared errors are averaged over
starts before the root is taken. Baselines: persistence (the wind at the start, unchanged) and climatology.

The **useful horizon** is the last lead time up to which the forecast's RMSE is below climatology's at every step.

Uncertainty: 95% intervals from 2,000 bootstrap resamples of blocks of four consecutive starts, because nearby weeks are alike. Differences
between methods are paired by start.

Regions: tropics (20S to 20N), northern extratropics (20N to 90N), southern extratropics (20S to 90S).

## Hypotheses and pass rules

| | Claim | Passes if |
|---|---|---|
| H1 | The small model is useful for a week | the global useful horizon is at least 7 days, and the lower end of its interval is too |
| H2 | The forecast fades | at day 10, the area with wind of 15 m/s or more is at least 25% smaller than in ERA5, and the interval excludes zero |
| H3 | The tropics lose skill first | the tropical horizon is shorter than both extratropical ones, in at least 95% of resamples |
| H4 | Northern winter is harder | day-5 RMSE in the northern extratropics is at least 20% larger for starts in December to February than in June to August, and the interval of the ratio excludes 1 |
| H5 | A free correction helps | blending the forecast with climatology, one weight per lead time fitted on 2021, lowers day-10 global RMSE in 2022 by at least 5%, and the interval excludes zero |
| H6 | The model has no butterfly effect | a 0.1 K warm spot over Dhaka changes the day-10 global wind by less than 10% of the day-10 forecast error, averaged over four starts |

## The butterfly test

A Gaussian warm spot, 300 km wide (standard deviation), is added at Dhaka (23.8N, 90.4E) to the temperature at every level and at 2 m, at both
input times. Sizes: 0.01, 0.1 and 1 K. Four starts in 2022: the first Saturday of January, April, July and October. These forecasts run in
32-bit precision, because the demo's 16-bit format could round the change away. The same starts are also run in the demo's 16-bit format, which shows how much
rounding alone changes the forecast.

## Four storms

Chosen by name, so they illustrate and prove nothing about average skill. Each forecast starts at 06 UTC exactly five days before the date
of landfall: Eunice (18 February 2022, United Kingdom), Nanmadol (18 September, Japan), Ian (28 September, Florida) and Sitrang
(24 October, Bangladesh). For each we report the highest wind within 500 km of the landfall point during that day, in the forecast and in ERA5.
A 1 degree grid cannot hold the core of a tropical cyclone, so both numbers are far below what people on the ground felt.

## Changes

- 2026-12-23, before scoring: the climatology was going to be the 1.5 degree file interpolated to 1 degree. On nine test hours that raised climatology's
  error from 5.535 to 5.552 m/s, which would favour the model. The 0.25 degree file, sampled at the model's own points, replaces it.
- 2026-12-23, before scoring: the way to 1 degree is settled. Every fourth point of the 0.25 degree archive equals DeepMind's sample exactly;
  the archive's own 1 degree version (area averages) differs by 0.52 m/s in the 10 m u wind.
- 2026-12-23, before scoring: the butterfly test also repeats the unperturbed 32-bit forecast, to measure how much the GPU alone changes a run.
- 2026-12-23, before scoring: matrix products now run in full 32-bit precision. A four-step trial of the January start on a laptop GPU showed that a
  plain repeat differed by 0.0018 m/s after six hours, about as much as the 0.01 K and 0.1 K spots, because newer GPUs shorten 32-bit matrix products by
  default. With full precision the repeat differs by 0.000005 m/s and the two spots by 0.00006 and 0.0006 m/s. The rule for H6 is unchanged.
