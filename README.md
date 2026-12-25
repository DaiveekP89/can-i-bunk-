Can I Bunk?

An attendance tracker that answers one question: can you skip the next class and still meet your attendance requirement?

Live preview: https://can-fvkatr-preview.freebuff.site/

Features
Add, edit and delete subjects
Set the required attendance percentage (default 75%)
Mark classes as Present or Absent, with Undo
See each subject's percentage
See how many classes you can miss, or must attend
Data is saved in your browser (localStorage)
Works on phones
How it works

With a classes attended out of t, and a requirement r (75% is 0.75):

Situation	Formula
At or above the requirement	can miss floor(a / r) - t
Below the requirement	must attend ceil((r * t - a) / (1 - r))

Example: 18 out of 20 at 75% means you can miss floor(18 / 0.75) - 20 = 4 classes.

If the requirement is 100% and you have already missed a class, it can no longer be reached.

Tech stack

HTML, CSS and JavaScript

Run locally
Download or clone this repository.
Open index.html in a browser.
Limitations
Data stays in one browser. Clearing browser data erases it.
There is no login or sync between devices.
Check your college's own attendance rules before relying on the result.
