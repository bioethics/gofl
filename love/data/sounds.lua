-- Sound recipes, converted from sfx.js by tools/convert_sounds.js: oscillators and noise, no samples.
return {
  aimStart = {gain=0.18,minInterval=0.05, voices = {
    {type="sine",f0=200,f1=130,dur=0.06,gain=0.9},
  }},
  shot = {gain=0.55, voices = {
    {type="noise",dur=0.045,attack=0.001,gain=0.5,filter={type="highpass",freq=1400}},
    {type="triangle",f0=360,f1=90,dur=0.16,attack=0.002,gain=1},
    {type="sine",f0=180,f1=60,dur=0.18,gain=0.5},
  }},
  bounce = {gain=0.4,minInterval=0.04, voices = {
    {type="sine",f0=260,f1=120,dur=0.09,attack=0.001,gain=1},
    {type="noise",dur=0.03,attack=0.001,gain=0.25,filter={type="highpass",freq=900}},
  }},
  bounceSoft = {gain=0.34,minInterval=0.04, voices = {
    {type="sine",f0=170,f1=95,dur=0.1,gain=1},
    {type="noise",dur=0.05,gain=0.18,filter={type="lowpass",freq=500}},
  }},
  bounceIce = {gain=0.3,minInterval=0.04, voices = {
    {type="triangle",f0=1300,f1=760,dur=0.08,attack=0.001,gain=0.8},
    {type="sine",f0=2100,f1=1500,dur=0.05,gain=0.3},
  }},
  thunk = {gain=0.4,minInterval=0.04, voices = {
    {type="square",f0=150,f1=78,dur=0.1,gain=0.7,filter={type="lowpass",freq=700}},
    {type="sine",f0=120,f1=60,dur=0.11,gain=0.6},
  }},
  bumper = {gain=0.45,minInterval=0.03, voices = {
    {type="sine",f0=300,f1=780,dur=0.13,attack=0.001,gain=1},
    {type="triangle",f0=600,f1=1180,dur=0.1,gain=0.4},
  }},
  flap = {gain=0.34, voices = {
    {type="noise",dur=0.1,attack=0.004,gain=0.7,filter={type="bandpass",freq=700,q=0.8}},
    {type="noise",dur=0.08,delay=0.07,gain=0.5,filter={type="bandpass",freq=850,q=0.8}},
    {type="sine",f0=520,f1=300,dur=0.12,gain=0.25},
  }},
  superFlap = {gain=0.4, voices = {
    {type="noise",dur=0.5,attack=0.05,gain=0.8,filter={type="bandpass",freq=500,freqEnd=1400,q=0.7}},
    {type="sine",f0=300,f1=620,dur=0.5,gain=0.25},
  }},
  slam = {gain=0.6, voices = {
    {type="noise",dur=0.05,attack=0.001,gain=0.5,filter={type="lowpass",freq=2200,freqEnd=400}},
    {type="sine",f0=190,f1=46,dur=0.26,attack=0.002,gain=1},
    {type="sine",f0=64,dur=0.32,gain=0.5},
    {type="sawtooth",f0=150,f1=40,dur=0.16,gain=0.3,filter={type="lowpass",freq=600}},
  }},
  superSlam = {gain=0.82, voices = {
    {type="noise",dur=0.08,attack=0.001,gain=0.6,filter={type="lowpass",freq=2600,freqEnd=300}},
    {type="sine",f0=230,f1=36,dur=0.5,attack=0.002,gain=1},
    {type="sine",f0=48,dur=0.6,gain=0.6},
    {type="sawtooth",f0=180,f1=32,dur=0.28,gain=0.34,filter={type="lowpass",freq=700}},
    {type="sine",f0=392,dur=0.45,delay=0.05,attack=0.01,gain=0.16},
  }},
  superSlamCharge = {gain=0.3, voices = {
    {type="sine",f0=200,f1=720,dur=0.3,attack=0.02,gain=0.8},
    {type="triangle",f0=100,f1=360,dur=0.3,gain=0.3},
  }},
  slamDenied = {gain=0.26,minInterval=0.05, voices = {
    {type="square",f0=150,f1=104,dur=0.07,gain=0.5,filter={type="lowpass",freq=520}},
    {type="noise",dur=0.025,gain=0.1,filter={type="highpass",freq=1400}},
  }},
  sink = {gain=0.5, voices = {
    {type="sine",f0=300,f1=150,dur=0.12,gain=0.9},
    {type="sine",f0=660,dur=0.18,delay=0.1,attack=0.004,gain=0.6},
    {type="sine",f0=990,dur=0.22,delay=0.16,attack=0.004,gain=0.4},
  }},
  splash = {gain=0.5, voices = {
    {type="noise",dur=0.12,attack=0.001,gain=0.6,filter={type="highpass",freq=1800}},
    {type="noise",dur=0.35,attack=0.006,gain=0.7,filter={type="bandpass",freq=900,freqEnd=300,q=0.6}},
    {type="sine",f0=680,f1=170,dur=0.22,gain=0.5},
    {type="sine",f0=1500,f1=900,dur=0.06,delay=0.14,gain=0.22},
    {type="sine",f0=1180,f1=640,dur=0.07,delay=0.2,gain=0.18},
    {type="sine",f0=1900,f1=1300,dur=0.05,delay=0.26,gain=0.14},
  }},
  explosion = {gain=0.62, voices = {
    {type="noise",dur=0.5,attack=0.003,gain=0.9,filter={type="lowpass",freq=1800,freqEnd=200}},
    {type="sine",f0=130,f1=40,dur=0.5,gain=0.8},
    {type="sawtooth",f0=90,f1=30,dur=0.32,gain=0.3,filter={type="lowpass",freq=500}},
    {type="noise",dur=1.2,attack=0.05,delay=0.06,gain=0.4,filter={type="lowpass",freq=300,freqEnd=90}},
    {type="sine",f0=46,f1=26,dur=1.1,attack=0.02,delay=0.04,gain=0.45},
  }},
  explosionBig = {gain=0.8, voices = {
    {type="noise",dur=0.7,attack=0.002,gain=1,filter={type="lowpass",freq=2400,freqEnd=160}},
    {type="sine",f0=100,f1=28,dur=0.6,gain=0.9},
    {type="sawtooth",f0=70,f1=24,dur=0.45,gain=0.4,filter={type="lowpass",freq=400}},
  }},
  asteroidImpact = {gain=0.9, voices = {
    {type="noise",dur=0.09,attack=0.0008,gain=1,filter={type="highpass",freq=1200}},
    {type="noise",dur=0.8,attack=0.002,gain=1,filter={type="lowpass",freq=2200,freqEnd=120}},
    {type="sine",f0=120,f1=24,dur=0.7,gain=1},
    {type="sawtooth",f0=80,f1=22,dur=0.5,gain=0.45,filter={type="lowpass",freq=420}},
    {type="noise",dur=1.6,attack=0.05,delay=0.07,gain=0.5,filter={type="lowpass",freq=260,freqEnd=70}},
    {type="sine",f0=40,f1=22,dur=1.3,attack=0.02,delay=0.03,gain=0.55},
  }},
  ballVaporize = {gain=0.6, voices = {
    {type="sawtooth",f0=900,f1=60,dur=0.3,attack=0.001,gain=0.5,filter={type="lowpass",freq=2000,freqEnd=300}},
    {type="noise",dur=0.35,attack=0.002,gain=0.7,filter={type="bandpass",freq=1800,freqEnd=400,q=0.6}},
    {type="square",f0=220,f1=40,dur=0.18,attack=0.001,gain=0.4,filter={type="lowpass",freq=900}},
    {type="sine",f0=80,f1=30,dur=0.4,gain=0.5},
  }},
  lavaBurst = {gain=0.5, voices = {
    {type="noise",dur=0.5,attack=0.01,gain=0.55,filter={type="highpass",freq=2400,freqEnd=1200}},
    {type="noise",dur=0.9,attack=0.04,delay=0.05,gain=0.4,filter={type="bandpass",freq=700,freqEnd=200,q=0.5}},
    {type="sine",f0=70,f1=44,dur=0.6,gain=0.4},
  }},
  windGust = {gain=0.5,minInterval=0.3, voices = {
    {type="noise",dur=1.1,attack=0.26,gain=0.55,filter={type="bandpass",freq=300,freqEnd=900,q=0.5}},
    {type="noise",dur=0.9,attack=0.18,delay=0.12,gain=0.4,filter={type="lowpass",freq=600,freqEnd=180}},
  }},
  missileLaunch = {gain=0.5, voices = {
    {type="noise",dur=0.4,attack=0.01,gain=0.7,filter={type="bandpass",freq=300,freqEnd=1200,q=0.6}},
    {type="sawtooth",f0=110,f1=300,dur=0.4,gain=0.4,filter={type="lowpass",freq=1600}},
  }},
  turretFire = {gain=0.34,minInterval=0.05, voices = {
    {type="square",f0=180,f1=60,dur=0.09,attack=0.001,gain=0.6,filter={type="lowpass",freq=1100}},
    {type="noise",dur=0.22,attack=0.004,gain=0.4,filter={type="bandpass",freq=600,freqEnd=1700,q=0.7}},
  }},
  enemySpot = {gain=0.34,minInterval=0.04, voices = {
    {type="triangle",f0=440,f1=760,dur=0.06,attack=0.002,gain=0.8},
    {type="triangle",f0=700,f1=1180,dur=0.09,delay=0.05,attack=0.002,gain=0.7},
  }},
  enemyCatch = {gain=0.5, voices = {
    {type="square",f0=220,f1=70,dur=0.1,attack=0.001,gain=0.7,filter={type="lowpass",freq=900}},
    {type="noise",dur=0.06,attack=0.001,gain=0.35,filter={type="bandpass",freq=1200,q=0.8}},
    {type="sine",f0=320,f1=90,dur=0.16,gain=0.6},
  }},
  glassShatter = {gain=0.5, voices = {
    {type="noise",dur=0.16,attack=0.001,gain=0.6,filter={type="highpass",freq=3000}},
    {type="triangle",f0=2400,f1=1800,dur=0.12,gain=0.4},
    {type="sine",f0=3200,f1=2600,dur=0.1,delay=0.04,gain=0.3},
    {type="sine",f0=2000,f1=1500,dur=0.14,delay=0.09,gain=0.24},
    {type="triangle",f0=1500,f1=900,dur=0.18,delay=0.14,gain=0.2},
  }},
  birdie = {gain=0.4, voices = {
    {type="triangle",f0=760,dur=0.09,attack=0.002,gain=0.8},
    {type="triangle",f0=1010,dur=0.09,delay=0.08,attack=0.002,gain=0.8},
    {type="triangle",f0=1280,dur=0.14,delay=0.16,attack=0.002,gain=0.7},
  }},
  reward = {gain=0.42, voices = {
    {type="sine",f0=660,dur=0.12,attack=0.002,gain=0.8},
    {type="sine",f0=880,dur=0.14,delay=0.09,attack=0.002,gain=0.8},
    {type="sine",f0=1320,dur=0.22,delay=0.18,attack=0.002,gain=0.7},
  }},
  victory = {gain=0.5, voices = {
    {type="triangle",f0=523,dur=0.16,attack=0.003,gain=0.7},
    {type="triangle",f0=659,dur=0.16,delay=0.13,attack=0.003,gain=0.7},
    {type="triangle",f0=784,dur=0.16,delay=0.26,attack=0.003,gain=0.7},
    {type="triangle",f0=1047,dur=0.4,delay=0.39,attack=0.004,gain=0.8},
    {type="sine",f0=1047,dur=0.4,delay=0.39,gain=0.3},
  }},
  fail = {gain=0.36, voices = {
    {type="square",f0=380,f1=360,dur=0.16,gain=0.45,filter={type="lowpass",freq=1200}},
    {type="square",f0=300,f1=220,dur=0.34,delay=0.15,gain=0.45,filter={type="lowpass",freq=1000}},
  }},
  achievement = {gain=0.52,noTune=true, voices = {
    {type="sine",f0=1318,dur=0.5,attack=0.002,gain=0.55},
    {type="sine",f0=1976,dur=0.42,attack=0.002,gain=0.28},
    {type="sine",f0=2637,dur=0.34,attack=0.002,gain=0.15},
    {type="triangle",f0=1047,dur=0.1,delay=0,attack=0.001,gain=0.42},
    {type="triangle",f0=1319,dur=0.1,delay=0.06,attack=0.001,gain=0.42},
    {type="triangle",f0=1568,dur=0.14,delay=0.12,attack=0.001,gain=0.44},
    {type="triangle",f0=2093,dur=0.3,delay=0.18,attack=0.002,gain=0.42},
    {type="sine",f0=523,dur=0.6,delay=0.02,attack=0.004,gain=0.22},
    {type="sine",f0=784,dur=0.55,delay=0.02,attack=0.004,gain=0.16},
    {type="noise",dur=0.18,delay=0.16,gain=0.07,filter={type="highpass",freq=6000}},
  }},
  purchase = {gain=0.4, voices = {
    {type="sine",f0=1318,dur=0.08,attack=0.001,gain=0.7},
    {type="sine",f0=1760,dur=0.16,delay=0.06,attack=0.001,gain=0.7},
  }},
  repulsorOn = {gain=0.3, voices = {
    {type="sine",f0=120,f1=280,dur=0.26,attack=0.02,gain=0.8},
    {type="sine",f0=124,f1=286,dur=0.26,gain=0.4},
  }},
  repulsorOff = {gain=0.26, voices = {
    {type="sine",f0=280,f1=90,dur=0.32,gain=0.8},
  }},
  lost = {gain=0.3, voices = {
    {type="triangle",f0=520,f1=120,dur=0.4,attack=0.004,gain=0.7,filter={type="lowpass",freq=1400}},
  }},
  uiClick = {gain=0.16,minInterval=0.02,noTune=true, voices = {
    {type="sine",f0=760,f1=560,dur=0.035,attack=0.001,gain=0.8},
    {type="noise",dur=0.02,gain=0.12,filter={type="highpass",freq=2000}},
  }},
}
