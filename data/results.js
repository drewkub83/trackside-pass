/* How it finished, one entry per completed race per series (like data/watch.js). Written after official
   results are posted. t = track id, d = event start day, s = series id (SERIES in data/series.js, so a
   weekend with several series -- Barber, Road Atlanta -- gets one entry per race, not one for the whole
   weekend), event = the race's name, groups = [{h: class, ...}]. Shown in place of the pre-race "cars to
   watch" list (Info tab) and as a "How it finished" card in the Race Day hub right after that series' race
   ends. Facts are only what published race reports said -- never guessed or inferred from standings.
   HEADLINES (the second array at the bottom of this file): 1-4 short lines per race saying what the published race report says mattered (how the race
     was won, the margin, a crash or penalty that decided it, the championship picture). Kept apart from RESULTS on purpose: the automatic readers
     (tools/*_update.py) rebuild their own RESULTS entries every 30 minutes and would wipe anything added to an entry. One row per race:
     ["<t>|<d>|<s>|<race, or empty>", ["line", ...], "Site names"] -- the key is the same t, d, s and race as the RESULTS entry. Each line 15-200 characters,
     only facts the report states, paraphrased, no opinion. The Race Day hub shows them under "How it finished" and the Home results popup above the
     full order. The Results routine appends rows (tools/due_updates.js, reason "headlines"); a race without a row shows none.
   Each group is EITHER:
     - order: the finishing order, one string per position ("1. #24 BMW M Team WRT — van der Linde/Vanthoor"),
       as many places as the source actually gives (the Race Day hub shows the first 5, the Info tab all of
       them) -- use this when a real finishing order was published, which is the normal case; OR
     - the older winner/gap/podium shape (a single winner line plus an optional couple of names below it),
       kept for entries where only the winner was confirmed.
   "Pick your podium" (data/entries.js): when the weekend has an entry for the series there, the games are scored from these lines. Then (1) every group's `h` must be
   EXACTLY a class name of that entry (IMSA: GTP, LMP2, GTD PRO, GTD; GT World Challenge America: Pro, Pro-Am, Am; Formula 1 and IndyCar: Race), never a variant such as
   "Pro-Am (overall winner)"; (2) give the top THREE of every class whenever the report names them, one line each with the car number as "#NN" ("1. #24 BMW M Team WRT ...");
   (3) a weekend with two races: write one entry per race with `race` = the race session's name; the game scores the first one. Places the report does not name stay out. */
const RESULTS = [
  { t:"yas-marina", d:"2026-12-04", s:"f1", event:"Abu Dhabi Grand Prix",
    groups:[
      { h:"Race", order:[
        "1. #3 Max Verstappen (Red Bull Racing)",
        "2. #81 Oscar Piastri (McLaren)",
        "3. #12 Kimi Antonelli (Mercedes)",
        "4. #63 George Russell (Mercedes)",
        "5. #1 Lando Norris (McLaren)",
        "6. #44 Lewis Hamilton (Ferrari)",
        "7. #16 Charles Leclerc (Ferrari)",
        "8. #6 Isack Hadjar (Red Bull Racing)",
        "9. #10 Pierre Gasly (Alpine)",
        "10. #87 Oliver Bearman (Haas)",
        "11. #43 Franco Colapinto (Alpine)",
        "12. #27 Nico Hülkenberg (Audi)",
        "13. #30 Liam Lawson (Racing Bulls)",
        "14. #55 Carlos Sainz (Williams)",
        "15. #51 Rafael Camara (Haas)",
        "16. #14 Fernando Alonso (Aston Martin)",
        "17. #23 Alexander Albon (Williams)",
        "18. #18 Lance Stroll (Aston Martin)",
        "19. #11 Sergio Pérez (Cadillac)",
        "20. #5 Gabriel Bortoleto (Audi)",
        "21. #77 Valtteri Bottas (Cadillac)",
        "22. #41 Arvid Lindblad (Racing Bulls)"
      ] }
    ],
    note:"(automatic update) Source: api.jolpi.ca (Ergast-compatible mirror of the official FIA race classification), full classification of the Grand Prix on 2026-12-06. Sprint results are not included." },
  { t:"lusail", d:"2026-11-27", s:"f1", event:"Qatar Grand Prix",
    groups:[
      { h:"Race", order:[
        "1. #12 Kimi Antonelli (Mercedes)",
        "2. #63 George Russell (Mercedes)",
        "3. #81 Oscar Piastri (McLaren)",
        "4. #3 Max Verstappen (Red Bull Racing)",
        "5. #1 Lando Norris (McLaren)",
        "6. #44 Lewis Hamilton (Ferrari)",
        "7. #16 Charles Leclerc (Ferrari)",
        "8. #6 Isack Hadjar (Red Bull Racing)",
        "9. #30 Liam Lawson (Racing Bulls)",
        "10. #5 Gabriel Bortoleto (Audi)",
        "11. #87 Oliver Bearman (Haas)",
        "12. #27 Nico Hülkenberg (Audi)",
        "13. #43 Franco Colapinto (Alpine)",
        "14. #10 Pierre Gasly (Alpine)",
        "15. #55 Carlos Sainz (Williams)",
        "16. #51 Rafael Camara (Haas)",
        "17. #23 Alexander Albon (Williams)",
        "18. #11 Sergio Pérez (Cadillac)",
        "19. #77 Valtteri Bottas (Cadillac)",
        "20. #14 Fernando Alonso (Aston Martin)",
        "21. #18 Lance Stroll (Aston Martin)",
        "22. #41 Arvid Lindblad (Racing Bulls)"
      ] }
    ],
    note:"(automatic update) Source: api.jolpi.ca (Ergast-compatible mirror of the official FIA race classification), full classification of the Grand Prix on 2026-11-29. Sprint results are not included." },
  { t:"valencia", d:"2026-11-27", s:"motogp", event:"Grand Prix of Valencia",
    groups:[
      { h:"Race", order:[
        "1. #25 Raul Fernandez (SuperFile Trackhouse MotoGP Team)",
        "2. #93 Marc Marquez (Ducati Lenovo Team)",
        "3. #37 Pedro Acosta (Red Bull KTM Factory Racing)",
        "4. #72 Marco Bezzecchi (Aprilia Racing)",
        "5. #89 Jorge Martin (Aprilia Racing)",
        "6. #79 Ai Ogura (SuperFile Trackhouse MotoGP Team)",
        "7. #54 Fermin Aldeguer (BK8 Gresini Racing MotoGP)",
        "8. #23 Enea Bastianini (Red Bull KTM Tech3)",
        "9. #49 Fabio Di Giannantonio (Pertamina Enduro VR46 Racing Team)",
        "10. #36 Joan Mir (Honda HRC Castrol)",
        "11. #44 Pol Espargaro (Red Bull KTM Tech3)",
        "12. #11 Diogo Moreira (Pro Honda LCR)",
        "13. #5 Johann Zarco (Castrol Honda LCR)",
        "14. #20 Fabio Quartararo (Monster Energy Yamaha MotoGP Team)",
        "15. #10 Luca Marini (Honda HRC Castrol)",
        "16. #21 Franco Morbidelli (Pertamina Enduro VR46 Racing Team)",
        "17. #33 Brad Binder (Red Bull KTM Factory Racing)",
        "18. #42 Alex Rins (Monster Energy Yamaha MotoGP Team)",
        "19. #47 Augusto Fernandez (Prima Pramac Yamaha MotoGP)",
        "20. #43 Jack Miller (Prima Pramac Yamaha MotoGP)"
      ] }
    ],
    note:"(automatic update) Source: the MotoGP results service (api.pulselive.motogp.com, the data motogp.com is drawn from), full classification of the Sunday Grand Prix, race day 2026-11-29." },
  { t:"portimao", d:"2026-11-20", s:"motogp", event:"Grand Prix of Portugal",
    groups:[
      { h:"Race", order:[
        "1. #72 Marco Bezzecchi (Aprilia Racing)",
        "2. #89 Jorge Martin (Aprilia Racing)",
        "3. #25 Raul Fernandez (SuperFile Trackhouse MotoGP Team)",
        "4. #49 Fabio Di Giannantonio (Pertamina Enduro VR46 Racing Team)",
        "5. #79 Ai Ogura (SuperFile Trackhouse MotoGP Team)",
        "6. #54 Fermin Aldeguer (BK8 Gresini Racing MotoGP)",
        "7. #33 Brad Binder (Red Bull KTM Factory Racing)",
        "8. #93 Marc Marquez (Ducati Lenovo Team)",
        "9. #10 Luca Marini (Honda HRC Castrol)",
        "10. #27 Iker Lecuona (Ducati Lenovo Team)",
        "11. #23 Enea Bastianini (Red Bull KTM Tech3)",
        "12. #20 Fabio Quartararo (Monster Energy Yamaha MotoGP Team)",
        "13. #43 Jack Miller (Prima Pramac Yamaha MotoGP)",
        "14. #42 Alex Rins (Monster Energy Yamaha MotoGP Team)",
        "15. #21 Franco Morbidelli (Pertamina Enduro VR46 Racing Team)",
        "16. #44 Pol Espargaro (Red Bull KTM Tech3)",
        "17. #96 Jake Dixon (Honda HRC Castrol)",
        "18. #47 Augusto Fernandez (Prima Pramac Yamaha MotoGP)"
      ] }
    ],
    note:"(automatic update) Source: the MotoGP results service (api.pulselive.motogp.com, the data motogp.com is drawn from), full classification of the Sunday Grand Prix, race day 2026-11-22." },
  { t:"las-vegas", d:"2026-11-19", s:"f1", event:"Las Vegas Grand Prix",
    groups:[
      { h:"Race", order:[
        "1. #3 Max Verstappen (Red Bull Racing)",
        "2. #1 Lando Norris (McLaren)",
        "3. #81 Oscar Piastri (McLaren)",
        "4. #12 Kimi Antonelli (Mercedes)",
        "5. #10 Pierre Gasly (Alpine)",
        "6. #43 Franco Colapinto (Alpine)",
        "7. #44 Lewis Hamilton (Ferrari)",
        "8. #55 Carlos Sainz (Williams)",
        "9. #63 George Russell (Mercedes)",
        "10. #16 Charles Leclerc (Ferrari)",
        "11. #27 Nico Hülkenberg (Audi)",
        "12. #5 Gabriel Bortoleto (Audi)",
        "13. #87 Oliver Bearman (Haas)",
        "14. #30 Liam Lawson (Racing Bulls)",
        "15. #6 Isack Hadjar (Red Bull Racing)",
        "16. #51 Rafael Camara (Haas)",
        "17. #18 Lance Stroll (Aston Martin)",
        "18. #77 Valtteri Bottas (Cadillac)",
        "19. #14 Fernando Alonso (Aston Martin)",
        "20. #41 Arvid Lindblad (Racing Bulls)",
        "21. #11 Sergio Pérez (Cadillac)",
        "22. #23 Alexander Albon (Williams)"
      ] }
    ],
    note:"(automatic update) Source: api.jolpi.ca (Ergast-compatible mirror of the official FIA race classification), full classification of the Grand Prix on 2026-11-22. Sprint results are not included." },
  { t:"cota", d:"2026-10-23", s:"f1academy", race:"Feature Race - F1 Academy", event:"F1 Academy: Feature Race (United States Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #3 Nina Gademan (MP Motorsport)",
        "2. #9 Payton Westcott (PREMA Racing)",
        "3. #19 Natalia Granada (PREMA Racing)",
        "4. #95 Jade Jacquet (ART Grand Prix)",
        "5. #5 Emma Felbermayr (Rodin Motorsport)",
        "6. #14 Lisa Billard (ART Grand Prix)",
        "7. #56 Rachel Robertson (Hitech)",
        "8. #20 Ella Lloyd (Rodin Motorsport)",
        "9. #32 Esmee Kosterman (MP Motorsport)",
        "10. #4 Megan Bruce (Campos Racing)",
        "11. #28 Ella Stevens (Rodin Motorsport)",
        "12. #8 Mathilda Paatz (PREMA Racing)",
        "13. #55 Ava Dobson (Hitech)",
        "14. #91 Kaylee Countryman (ART Grand Prix)",
        "15. #18 Rafaela Ferreira (Campos Racing)"
      ] }
    ],
    note:"(automatic update) Source: the series' f1academy.com results page, full classification of Feature Race - F1 Academy, race day 2026-10-25." },
  { t:"cota", d:"2026-10-23", s:"f1academy", race:"Reverse Grid Race - F1 Academy", event:"F1 Academy: Reverse Grid Race (United States Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #12 Alba Larsen (MP Motorsport)",
        "2. #21 Alisha Palmowski (Campos Racing)",
        "3. #14 Lisa Billard (ART Grand Prix)",
        "4. #5 Emma Felbermayr (Rodin Motorsport)",
        "5. #3 Nina Gademan (MP Motorsport)",
        "6. #9 Payton Westcott (PREMA Racing)",
        "7. #4 Megan Bruce (Campos Racing)",
        "8. #20 Ella Lloyd (Rodin Motorsport)",
        "9. #8 Mathilda Paatz (PREMA Racing)",
        "10. #91 Kaylee Countryman (ART Grand Prix)",
        "11. #32 Esmee Kosterman (MP Motorsport)",
        "12. #28 Ella Stevens (Rodin Motorsport)",
        "13. #18 Rafaela Ferreira (Campos Racing)",
        "14. #19 Natalia Granada (PREMA Racing)",
        "15. #56 Rachel Robertson (Hitech)"
      ] }
    ],
    note:"(automatic update) Source: the series' f1academy.com results page, full classification of Reverse Grid Race - F1 Academy, race day 2026-10-24." },
  { t:"cota", d:"2026-10-23", s:"f1academy", race:"Opening Race - F1 Academy", event:"F1 Academy: Opening Race (United States Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #21 Alisha Palmowski (Campos Racing)",
        "2. #3 Nina Gademan (MP Motorsport)",
        "3. #12 Alba Larsen (MP Motorsport)",
        "4. #14 Lisa Billard (ART Grand Prix)",
        "5. #5 Emma Felbermayr (Rodin Motorsport)",
        "6. #19 Natalia Granada (PREMA Racing)",
        "7. #9 Payton Westcott (PREMA Racing)",
        "8. #32 Esmee Kosterman (MP Motorsport)",
        "9. #28 Ella Stevens (Rodin Motorsport)",
        "10. #95 Jade Jacquet (ART Grand Prix)",
        "11. #8 Mathilda Paatz (PREMA Racing)",
        "12. #91 Kaylee Countryman (ART Grand Prix)",
        "13. #4 Megan Bruce (Campos Racing)",
        "14. #18 Rafaela Ferreira (Campos Racing)",
        "15. #45 Alexia Danielsson (WCD) (Hitech)",
        "16. #20 Ella Lloyd (Rodin Motorsport)"
      ] }
    ],
    note:"(automatic update) Source: the series' f1academy.com results page, full classification of Opening Race - F1 Academy, race day 2026-10-23." },
  { t:"cota", d:"2026-10-23", s:"carrera", race:"Race 2 of 2 - Porsche Carrera Cup", event:"Porsche Carrera Cup North America: Race 2 of 2 (United States Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #77 Tyler Maxson (Topp Racing)",
        "2. #40 Janne Stiak (ACI Motorsports)",
        "3. #96 Jared Thomas (JTR Motorsports Engineering)",
        "4. #78 Cole Kleck (Topp Racing)",
        "5. #71 Paul Bocuse (Kellymoss)",
        "6. #9 Callum Hedge (JDX Racing)",
        "7. #39 John Jodoin (ACI Motorsports)",
        "8. #6 Alex Pratt (ACI Motorsports)",
        "9. #23 Connor Bloum (JDX Racing)",
        "10. #24 Aaron Jeansonne (Kellymoss)",
        "11. #54 Patrick Mulcahy (ACI Motorsports)",
        "12. #3 Nikita Lastochkin (CSM - Reis Nichols)",
        "13. #14 James Sofronas (GMG Racing)",
        "14. #45 Scott Blind (Ruckus Racing)",
        "15. #53 Rob Walker (JTR Motorsports Engineering)",
        "16. #70 Joel Johnson (JDX Racing)",
        "17. #58 Steve Wetterau (Kellymoss)",
        "18. #98 Dan Drohan (CHR)",
        "19. #29 Josh Conley (Kellymoss)",
        "20. #60 Kevin Stadtlander (JDX Racing)"
      ] }
    ],
    note:"(automatic update) Source: the series' porschecarreracup.us results page, full classification of Race 2 of 2 - Porsche Carrera Cup, race day 2026-10-25." },
  { t:"cota", d:"2026-10-23", s:"carrera", race:"Race 1 of 2 - Porsche Carrera Cup", event:"Porsche Carrera Cup North America: Race 1 of 2 (United States Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #40 Janne Stiak (ACI Motorsports)",
        "2. #24 Aaron Jeansonne (Kellymoss)",
        "3. #77 Tyler Maxson (Topp Racing)",
        "4. #9 Callum Hedge (JDX Racing)",
        "5. #96 Jared Thomas (JTR Motorsports Engineering)",
        "6. #71 Paul Bocuse (Kellymoss)",
        "7. #78 Cole Kleck (Topp Racing)",
        "8. #23 Connor Bloum (JDX Racing)",
        "9. #39 John Jodoin (ACI Motorsports)",
        "10. #14 James Sofronas (GMG Racing)",
        "11. #54 Patrick Mulcahy (ACI Motorsports)",
        "12. #99 Alan Metni (Kellymoss)",
        "13. #37 Sabre Cook (JDX Racing)",
        "14. #3 Nikita Lastochkin (CSM - Reis Nichols)",
        "15. #45 Scott Blind (Ruckus Racing)",
        "16. #53 Rob Walker (JTR Motorsports Engineering)",
        "17. #58 Steve Wetterau (Kellymoss)",
        "18. #70 Joel Johnson (JDX Racing)",
        "19. #6 Alex Pratt (ACI Motorsports)",
        "20. #60 Kevin Stadtlander (JDX Racing)",
        "21. #32 Kyle Washington (GMG Racing)",
        "22. #74 Matt Smith (ACI Motorsports)",
        "23. #88 Marco Cirone (ACI Motorsports)",
        "24. #29 Josh Conley (Kellymoss)",
        "25. #98 Dan Drohan (CHR)"
      ] }
    ],
    note:"(automatic update) Source: the series' porschecarreracup.us results page, full classification of Race 1 of 2 - Porsche Carrera Cup, race day 2026-10-24." },
  { t:"homestead-miami", d:"2026-11-06", s:"oreilly", race:"Race - O'Reilly Auto Parts Series", event:"NASCAR O'Reilly Auto Parts Series Championship Race",
    groups:[
      { h:"Race", order:[
        "1. #20 Brandon Jones (Joe Gibbs Racing)",
        "2. #1 Carson Kvapil (JR Motorsports)",
        "3. #19 Brent Crews (Joe Gibbs Racing)",
        "4. #2 Jesse Love (Richard Childress Racing)",
        "5. #99 Parker Retzlaff (Viking Motorsports)",
        "6. #00 Sheldon Creed (Haas Factory Team)",
        "7. #7 Justin Allgaier (JR Motorsports)",
        "8. #21 Austin Hill (Richard Childress Racing)",
        "9. #41 Sam Mayer (Haas Factory Team)",
        "10. #18 William Sawalich (Joe Gibbs Racing)",
        "11. #28 Kyle Sieg (RSS Racing)",
        "12. #39 Ryan Sieg (RSS Racing)",
        "13. #53 Will Rodgers (Joey Gase Motorsports)",
        "14. #54 Taylor Gray (Joe Gibbs Racing)",
        "15. #8 Sammy Smith (JR Motorsports)",
        "16. #87 Nicholas Sanchez (Peterson Racing Group)",
        "17. #48 Patrick Staropoli (Big Machine Racing)",
        "18. #88 Rajah Caruth (JR Motorsports)",
        "19. #96 Anthony Alfredo (Viking Motorsports)",
        "20. #92 Josh Williams (DGM Racing x JIM)",
        "21. #45 Lavar Scott (Alpha Prime Racing)",
        "22. #27 Jeb Burton (Jordan Anderson Racing Bommarito Autosport)",
        "23. #24 Harrison Burton (Sam Hunt Racing)",
        "24. #50 Preston Pardus (Pardus Racing Inc)",
        "25. #51 Jeremy Clements (Jeremy Clements Racing)",
        "26. #55 Joey Gase (Joey Gase Motorsports)",
        "27. #44 Brennan Poole (Alpha Prime Racing)",
        "28. #31 Blaine Perkins (Jordan Anderson Racing Bommarito Autosport)",
        "29. #02 Ryan Ellis (Young's Motorsports)",
        "30. #07 Josh Bilicki (SS GreenLight Racing)",
        "31. #32 Andrew Patterson (Jordan Anderson Racing Bommarito Autosport)",
        "32. #42 Brad Perez (Young's Motorsports)",
        "33. #26 Dean Thompson (Sam Hunt Racing)",
        "34. #17 Corey Day (Hendrick Motorsports)",
        "35. #47 Dawson Cram (Mike Harmon Racing)",
        "36. #91 Mason Maggio (DGM Racing x JIM)",
        "37. #0 Garrett Smithley (SS GreenLight Racing)",
        "38. #38 JJ Yeley (RSS Racing)"
      ] }
    ],
    note:"(automatic update) Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day 2026-11-07." },
  { t:"homestead-miami", d:"2026-11-06", s:"nascar", event:"NASCAR Cup Series Championship Race",
    groups:[
      { h:"Race", order:[
        "1. #12 Ryan Blaney (Team Penske)",
        "2. #45 Tyler Reddick (23XI Racing)",
        "3. #24 William Byron (Hendrick Motorsports)",
        "4. #20 Christopher Bell (Joe Gibbs Racing)",
        "5. #23 Bubba Wallace (23XI Racing)",
        "6. #11 Denny Hamlin (Joe Gibbs Racing)",
        "7. #2 Austin Cindric (Team Penske)",
        "8. #7 Daniel Suárez (Spire Motorsports)",
        "9. #4 Noah Gragson (Front Row Motorsports)",
        "10. #71 Michael McDowell (Spire Motorsports)",
        "11. #54 Ty Gibbs (Joe Gibbs Racing)",
        "12. #5 Kyle Larson (Hendrick Motorsports)",
        "13. #21 Josh Berry (Wood Brothers Racing)",
        "14. #38 Zane Smith (Front Row Motorsports)",
        "15. #33 Austin Hill (Richard Childress Racing)",
        "16. #48 Alex Bowman (Hendrick Motorsports)",
        "17. #22 Joey Logano (Team Penske)",
        "18. #34 Todd Gilliland (Front Row Motorsports)",
        "19. #88 Connor Zilisch (Trackhouse Racing)",
        "20. #43 Erik Jones (Legacy Motor Club)",
        "21. #77 Justin Haley (Spire Motorsports)",
        "22. #9 Chase Elliott (Hendrick Motorsports)",
        "23. #16 AJ Allmendinger (Kaulig Racing)",
        "24. #17 Chris Buescher (RFK Racing)",
        "25. #60 Ryan Preece (RFK Racing)",
        "26. #3 Austin Dillon (Richard Childress Racing)",
        "27. #1 Ross Chastain (Trackhouse Racing)",
        "28. #6 Brad Keselowski (RFK Racing)",
        "29. #41 Cole Custer (Haas Factory Team)",
        "30. #42 John H. Nemechek (Legacy Motor Club)",
        "31. #10 Ty Dillon (Kaulig Racing)",
        "32. #47 Ricky Stenhouse Jr (HYAK Motorsports)",
        "33. #35 Riley Herbst (23XI Racing)",
        "34. #97 Shane Van Gisbergen (Trackhouse Racing)",
        "35. #51 Cody Ware (Rick Ware Racing)",
        "36. #44 JJ Yeley (NY Racing Team)",
        "37. #62 Casey Mears (Beard Motorsports)",
        "38. #66 Chad Finchum (Garage 66)",
        "39. #19 Chase Briscoe (Joe Gibbs Racing)",
        "40. #67 Corey Heim (23XI Racing)"
      ] }
    ],
    note:"(automatic update) Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day 2026-11-08." },
  { t:"interlagos", d:"2026-11-06", s:"f1", event:"Brazilian Grand Prix",
    groups:[
      { h:"Race", order:[
        "1. #1 Lando Norris (McLaren)",
        "2. #3 Max Verstappen (Red Bull Racing)",
        "3. #6 Isack Hadjar (Red Bull Racing)",
        "4. #63 George Russell (Mercedes)",
        "5. #12 Kimi Antonelli (Mercedes)",
        "6. #81 Oscar Piastri (McLaren)",
        "7. #30 Liam Lawson (Racing Bulls)",
        "8. #16 Charles Leclerc (Ferrari)",
        "9. #44 Lewis Hamilton (Ferrari)",
        "10. #27 Nico Hülkenberg (Audi)",
        "11. #41 Arvid Lindblad (Racing Bulls)",
        "12. #14 Fernando Alonso (Aston Martin)",
        "13. #43 Franco Colapinto (Alpine)",
        "14. #10 Pierre Gasly (Alpine)",
        "15. #23 Alexander Albon (Williams)",
        "16. #5 Gabriel Bortoleto (Audi)",
        "17. #87 Oliver Bearman (Haas)",
        "18. #11 Sergio Pérez (Cadillac)",
        "19. #55 Carlos Sainz (Williams)",
        "20. #51 Rafael Camara (Haas)",
        "21. #18 Lance Stroll (Aston Martin)",
        "22. #77 Valtteri Bottas (Cadillac)"
      ] }
    ],
    note:"(automatic update) Source: api.jolpi.ca (Ergast-compatible mirror of the official FIA race classification), full classification of the Grand Prix on 2026-11-08. Sprint results are not included." },
  { t:"lusail", d:"2026-11-06", s:"motogp", event:"Grand Prix of Qatar",
    groups:[
      { h:"Race", order:[
        "1. #72 Marco Bezzecchi (Aprilia Racing)",
        "2. #93 Marc Marquez (Ducati Lenovo Team)",
        "3. #25 Raul Fernandez (SuperFile Trackhouse MotoGP Team)",
        "4. #79 Ai Ogura (SuperFile Trackhouse MotoGP Team)",
        "5. #23 Enea Bastianini (Red Bull KTM Tech3)",
        "6. #37 Pedro Acosta (Red Bull KTM Factory Racing)",
        "7. #89 Jorge Martin (Aprilia Racing)",
        "8. #49 Fabio Di Giannantonio (Pertamina Enduro VR46 Racing Team)",
        "9. #5 Johann Zarco (Castrol Honda LCR)",
        "10. #27 Iker Lecuona (BK8 Gresini Racing MotoGP)",
        "11. #21 Franco Morbidelli (Pertamina Enduro VR46 Racing Team)",
        "12. #54 Fermin Aldeguer (BK8 Gresini Racing MotoGP)",
        "13. #12 Maverick Viñales (Red Bull KTM Tech3)",
        "14. #96 Jake Dixon (Honda HRC Castrol)"
      ] }
    ],
    note:"(automatic update) Source: the MotoGP results service (api.pulselive.motogp.com, the data motogp.com is drawn from), full classification of the Sunday Grand Prix, race day 2026-11-08." },
  { t:"monza", d:"2026-11-06", s:"wec", event:"6 Hours of Monza",
    groups:[
      { h:"Hypercar", order:[
        "1. #38 Cadillac Hertz Team Jota",
        "2. #36 Alpine Endurance Team",
        "3. #51 Ferrari AF Corse",
        "4. #94 Peugeot TotalEnergies",
        "5. #15 BMW M Team WRT",
        "6. #83 AF Corse",
        "7. #20 BMW M Team WRT",
        "8. #93 Peugeot TotalEnergies",
        "9. #50 Ferrari AF Corse",
        "10. #8 Toyota Racing",
        "11. #7 Toyota Racing",
        "12. #007 Aston Martin Thor Team",
        "13. #17 Genesis Magma Racing",
        "14. #009 Aston Martin Thor Team",
        "15. #12 Cadillac Hertz Team Jota",
        "16. #35 Alpine Endurance Team",
        "17. #19 Genesis Magma Racing"
      ] },
      { h:"LMGT3", order:[
        "1. #92 The Bend Manthey",
        "2. #23 Heart Of Racing Team",
        "3. #33 TF Sport",
        "4. #69 Team WRT",
        "5. #91 Manthey DK Engineering",
        "6. #79 Iron Lynx",
        "7. #61 Iron Lynx",
        "8. #21 Vista AF Corse",
        "9. #27 Heart Of Racing Team",
        "10. #78 Akkodis ASP Team",
        "11. #34 Racing Team Turkey By TF",
        "12. #77 Proton Competition",
        "13. #10 Garage 59",
        "14. #88 Proton Competition",
        "15. #87 Akkodis ASP Team",
        "16. #54 Vista AF Corse",
        "17. #58 Garage 59",
        "18. #32 Team WRT"
      ] }
    ],
    note:"(automatic update) Source: fiawec.com race summary page (race/summary/5066), full classification of each class, read 2026-11-17." },
  { t:"mexico-city", d:"2026-10-30", s:"f1", event:"Mexico City Grand Prix",
    groups:[
      { h:"Race", order:[
        "1. #3 Max Verstappen (Red Bull Racing)",
        "2. #44 Lewis Hamilton (Ferrari)",
        "3. #12 Kimi Antonelli (Mercedes)",
        "4. #16 Charles Leclerc (Ferrari)",
        "5. #1 Lando Norris (McLaren)",
        "6. #63 George Russell (Mercedes)",
        "7. #30 Liam Lawson (Racing Bulls)",
        "8. #5 Gabriel Bortoleto (Audi)",
        "9. #6 Isack Hadjar (Red Bull Racing)",
        "10. #50 Ryo Hirakawa (Haas)",
        "11. #23 Alexander Albon (Williams)",
        "12. #55 Carlos Sainz (Williams)",
        "13. #81 Oscar Piastri (McLaren)",
        "14. #27 Nico Hülkenberg (Audi)",
        "15. #43 Franco Colapinto (Alpine)",
        "16. #11 Sergio Pérez (Cadillac)",
        "17. #10 Pierre Gasly (Alpine)",
        "18. #41 Arvid Lindblad (Racing Bulls)",
        "19. #87 Oliver Bearman (Haas)",
        "20. #77 Valtteri Bottas (Cadillac)",
        "21. #18 Lance Stroll (Aston Martin)",
        "22. #14 Fernando Alonso (Aston Martin)"
      ] }
    ],
    note:"(automatic update) Source: api.jolpi.ca (Ergast-compatible mirror of the official FIA race classification), full classification of the Grand Prix on 2026-11-01. Sprint results are not included." },
  { t:"martinsville", d:"2026-10-30", s:"nascar", event:"Xfinity 500",
    groups:[
      { h:"Race", order:[
        "1. #24 William Byron (Hendrick Motorsports)",
        "2. #9 Chase Elliott (Hendrick Motorsports)",
        "3. #54 Ty Gibbs (Joe Gibbs Racing)",
        "4. #21 Josh Berry (Wood Brothers Racing)",
        "5. #97 Shane Van Gisbergen (Trackhouse Racing)",
        "6. #11 Denny Hamlin (Joe Gibbs Racing)",
        "7. #3 Austin Dillon (Richard Childress Racing)",
        "8. #23 Bubba Wallace (23XI Racing)",
        "9. #5 Kyle Larson (Hendrick Motorsports)",
        "10. #20 Christopher Bell (Joe Gibbs Racing)",
        "11. #1 Ross Chastain (Trackhouse Racing)",
        "12. #45 Tyler Reddick (23XI Racing)",
        "13. #48 Alex Bowman (Hendrick Motorsports)",
        "14. #19 Chase Briscoe (Joe Gibbs Racing)",
        "15. #34 Todd Gilliland (Front Row Motorsports)",
        "16. #71 Michael McDowell (Spire Motorsports)",
        "17. #88 Connor Zilisch (Trackhouse Racing)",
        "18. #22 Joey Logano (Team Penske)",
        "19. #38 Zane Smith (Front Row Motorsports)",
        "20. #33 Austin Hill (Richard Childress Racing)",
        "21. #77 Carson Hocevar (Spire Motorsports)",
        "22. #10 Ty Dillon (Kaulig Racing)",
        "23. #60 Ryan Preece (RFK Racing)",
        "24. #17 Chris Buescher (RFK Racing)",
        "25. #16 AJ Allmendinger (Kaulig Racing)",
        "26. #4 Noah Gragson (Front Row Motorsports)",
        "27. #6 Brad Keselowski (RFK Racing)",
        "28. #7 Daniel Suárez (Spire Motorsports)",
        "29. #43 Erik Jones (Legacy Motor Club)",
        "30. #47 Ricky Stenhouse Jr (HYAK Motorsports)",
        "31. #42 John H. Nemechek (Legacy Motor Club)",
        "32. #35 Riley Herbst (23XI Racing)",
        "33. #51 Cody Ware (Rick Ware Racing)",
        "34. #41 Cole Custer (Haas Factory Team)",
        "35. #12 Ryan Blaney (Team Penske)",
        "36. #2 Austin Cindric (Team Penske)",
        "37. #66 Josh Bilicki (Garage 66)"
      ] }
    ],
    note:"(automatic update) Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day 2026-11-01." },
  { t:"sepang", d:"2026-10-30", s:"motogp", event:"Grand Prix of Malaysia",
    groups:[
      { h:"Race", order:[
        "1. #93 Marc Marquez (Ducati Lenovo Team)",
        "2. #37 Pedro Acosta (Red Bull KTM Factory Racing)",
        "3. #73 Alex Marquez (BK8 Gresini Racing MotoGP)",
        "4. #79 Ai Ogura (SuperFile Trackhouse MotoGP Team)",
        "5. #23 Enea Bastianini (Red Bull KTM Tech3)",
        "6. #72 Marco Bezzecchi (Aprilia Racing)",
        "7. #10 Luca Marini (Honda HRC Castrol)",
        "8. #49 Fabio Di Giannantonio (Pertamina Enduro VR46 Racing Team)",
        "9. #33 Brad Binder (Red Bull KTM Factory Racing)",
        "10. #21 Franco Morbidelli (Pertamina Enduro VR46 Racing Team)",
        "11. #20 Fabio Quartararo (Monster Energy Yamaha MotoGP Team)",
        "12. #42 Alex Rins (Monster Energy Yamaha MotoGP Team)",
        "13. #63 Francesco Bagnaia (Ducati Lenovo Team)",
        "14. #12 Maverick Viñales (Red Bull KTM Tech3)",
        "15. #27 Iker Lecuona (BK8 Gresini Racing MotoGP)",
        "16. #43 Jack Miller (Prima Pramac Yamaha MotoGP)"
      ] }
    ],
    note:"(automatic update) Source: the MotoGP results service (api.pulselive.motogp.com, the data motogp.com is drawn from), full classification of the Sunday Grand Prix, race day 2026-11-01." },
  { t:"cota", d:"2026-10-23", s:"f1", event:"United States Grand Prix",
    groups:[
      { h:"Race", order:[
        "1. #12 Kimi Antonelli (Mercedes)",
        "2. #16 Charles Leclerc (Ferrari)",
        "3. #3 Max Verstappen (Red Bull Racing)",
        "4. #44 Lewis Hamilton (Ferrari)",
        "5. #1 Lando Norris (McLaren)",
        "6. #6 Isack Hadjar (Red Bull Racing)",
        "7. #81 Oscar Piastri (McLaren)",
        "8. #63 George Russell (Mercedes)",
        "9. #30 Liam Lawson (Racing Bulls)",
        "10. #10 Pierre Gasly (Alpine)",
        "11. #27 Nico Hülkenberg (Audi)",
        "12. #41 Arvid Lindblad (Racing Bulls)",
        "13. #5 Gabriel Bortoleto (Audi)",
        "14. #31 Esteban Ocon (Haas)",
        "15. #18 Lance Stroll (Aston Martin)",
        "16. #14 Fernando Alonso (Aston Martin)",
        "17. #23 Alexander Albon (Williams)",
        "18. #55 Carlos Sainz (Williams)",
        "19. #11 Sergio Pérez (Cadillac)",
        "20. #77 Valtteri Bottas (Cadillac)",
        "21. #43 Franco Colapinto (Alpine)",
        "22. #87 Oliver Bearman (Haas)"
      ] }
    ],
    note:"(automatic update) Source: api.jolpi.ca (Ergast-compatible mirror of the official FIA race classification), full classification of the Grand Prix on 2026-10-25. Sprint results are not included." },
  { t:"portimao", d:"2026-10-15", s:"gtwce", event:"GT World Challenge Europe: Portimão (Endurance Cup finale)",
    groups:[
      { h:"Pro", order:[
        "1. #17 Mercedes-AMG Team GetSpeed Mercedes-AMG GT3 EVO — Ralf Aron, Maximilian Götz, Fabian Schiller",
        "2. #80 Lionspeed GP Porsche 911 GT3 R EVO — Ricardo Feller, Thomas Preining, Bastian Buus",
        "3. #2 Boutsen VDS Porsche 911 GT3 R EVO — Morris Schuring, Dorian Boccolacci, Alessio Picariello",
        "4. #59 Garage 59 McLaren 720S GT3 EVO — Joseph Loake, Dean Macdonald, Jack Hawksworth",
        "5. #3 Mercedes-AMG Team Verstappen Racing Mercedes-AMG GT3 EVO — Ben Barnicoat, Chris Lulham, Max Verstappen"
      ] },
      { h:"Gold", order:[
        "1. #71 Selected Car Racing Ferrari 296 GT3 EVO — Frederik Schandorff, Malte Ebdrup, Simon Birch",
        "2. #998 Rowe Racing BMW M4 GT3 EVO — Ugo De Wilde, Tim Tramnitz, Jens Klingmann",
        "3. #60 JMW Motorsport Ferrari 296 GT3 EVO — Casper Stevenson, Giacomo Altoe, Konsta Lappalainen",
        "4. #4 Optimum Motorsport McLaren 720S GT3 EVO — Freddie Tomlinson, Harry George, Adam Smalley",
        "5. #99 Tresor Attempto Racing Audi R8 LMS GT3 EVO II — Dylan Pereira, Andrea Frassineti, Alex Aka"
      ] },
      { h:"Silver", order:[
        "1. #30 Team WRT BMW M4 GT3 EVO — Amaury Cordeel, Matisse Lismont, Ignacio Montenegro",
        "2. #6 GetSpeed Team Bartone Bros Mercedes-AMG GT3 EVO — Anthony Bartone, Aurelien Panis, Cesar Gazeau",
        "3. #66 Tresor Attempto Racing Audi R8 LMS GT3 EVO II — Sebastian Øgaard, Rocco Mazzola, Ariel Levi",
        "4. #5 Optimum Motorsport McLaren 720S GT3 EVO — Dante Rappange, Guilherme Oliveira, Mikey Porter",
        "5. #65 HRT Ford Racing Ford Mustang GT3 EVO — Maxime Oosten, Nicolas Baert, Eduardo Coseteng"
      ] },
      { h:"Bronze", order:[
        "1. #222 2Seas Motorsport Mercedes-AMG GT3 EVO — Kiern Jewiss, Charles Dawson, Reece Barr",
        "2. #87 Winward Racing Mercedes-AMG GT3 EVO — Gabriele Piana, Rinat Salikhov, Marvin Dienst",
        "3. #42 Oman Racing by Century Motorsport BMW M4 GT3 EVO — Javier Sagrera, Ahmad Al Harthy, Calan Williams",
        "4. #991 Paradine Competition BMW M4 GT3 EVO — James Kellett, Darren Leung, Robert De Haan",
        "5. #74 Kessel Racing Ferrari 296 GT3 EVO — Dustin Blattner, Lorenzo Patrese, Dennis Marschall"
      ] }
    ],
    note:"Source: the series' official Main Race classification, https://www.gt-world-challenge-europe.com/results/2026/portimao/main-race (top five per class)." },
  { t:"indianapolis", d:"2026-09-18", s:"weathertech", event:"TireRack.com Battle on the Bricks",
    groups:[
      { h:"GTP", winner:"#24 BMW M Team WRT BMW M Hybrid V8 — Sheldon van der Linde, Dries Vanthoor",
        gap:"Won with a late pass of the #31, by 2.926 seconds at the line — the team's first IMSA win.",
        podium:["#31 Whelen Cadillac V-Series.R — Earl Bamber, Jack Aitken"] },
      { h:"LMP2", winner:"#18 Era Motorsport ORECA 07-Gibson — Christian Rasmussen, Nick Boulle",
        gap:"Class win." },
      { h:"GTD PRO", winner:"#64 Ford Racing Ford Mustang GT3 — Dennis Olsen, Ben Barker",
        gap:"Won by 0.993 seconds over the #4 Corvette on the last lap.",
        podium:["#4 Corvette Racing Corvette Z06 GT3.R — Nicky Catsburg, Tommy Milner","#9 Pfaff Motorsports Lamborghini Temerario GT3 — Andrea Caldarelli, Sandy Mitchell"] },
      { h:"GTD", winner:"#96 Turner Motorsport BMW — Robby Foley, Patrick Gallagher",
        gap:"The team's first win at Indianapolis, and its 26th class win overall.",
        podium:["#57 Winward Racing Mercedes-AMG GT3 EVO — Philip Ellis, Russell Ward"] }
    ],
    note:"Source: IMSA.com race report, Sportscar365 and Daily Sportscar post-race notebooks, motorsport.com." },
  { t:"road-atlanta", d:"2026-09-30", s:"vp", event:"Race 1 of 2",
    groups:[
      { h:"LMP3", order:[
        "1. #18 Forbush Performance Duqueine D09 — Jules Caranta",
        "2. #1 Gebhardt Intralogistics Motorsports Duqueine D09 — Oscar Tunjo"
      ] },
      { h:"GSX", order:[
        "1. #8 RAFA Racing Toyota GR Supra GT4 EVO2 — Westin Workman"
      ] }
    ],
    note:"Sources: Sportscar365 (\"Caranta Claims First IMSA Win; Tunjo, Workman Wrap Up Titles\") and Daily Sportscar race reports, Oct 1, 2026 (via web search; direct fetch of imsa.com/sportscar365.com was blocked in this environment). Caranta led flag-to-flag for his first career IMSA win, 11.781 seconds ahead of Tunjo, which clinched the 2026 LMP3 title for Tunjo a round early. Workman's win clinched the 2026 GSX title. No finishers beyond 2nd (LMP3) or the winner (GSX) could be confirmed from available sources." },
  { t:"road-atlanta", d:"2026-09-30", s:"mx5", event:"Race 1 of 2",
    groups:[
      { h:"Championship", order:[
        "1. #44 BSI Racing — Bobby Gossett",
        "2. #23 McCumbee McAleer Racing — Justin Adakonis",
        "3. #96 JTR Motorsports Engineering — Jared Thomas",
        "4. #11 Advanced Autosports — Matt Novak"
      ] }
    ],
    note:"Sources: RACER (\"Gossett builds MX-5 Cup point lead with Road Atlanta win\") and SPEED SPORT (\"Gossett Closes On Title With Atlanta MX-5 Romp\"), Oct 2, 2026 (via web search; direct fetch of racer.com/speedsport.com was blocked in this environment). Gossett started 22nd and won by 0.320 seconds after seven lead changes. No finishers beyond 4th could be confirmed; a separately reported 5th place wasn't corroborated across sources, so it's left out." },
  { t:"road-atlanta", d:"2026-09-30", s:"carrera", event:"Race 1 of 2",
    groups:[
      { h:"Pro", order:[
        "1. #77 TOPP Racing — Tyler Maxson",
        "2. #24 Kellymoss — Aaron Jeansonne",
        "3. TOPP Racing — Cole Kleck",
        "4. JTR Motorsports Engineering — Jared Thomas"
      ] },
      { h:"Pro-Am", order:[
        "1. #99 Kellymoss — Alan Metni"
      ] },
      { h:"Masters", order:[
        "1. Ruckus Racing — Scott Blind",
        "2. Richard Edge"
      ] }
    ],
    note:"Sources: Porsche Motorsport North America (\"Maxson, Cirone strengthen championship leads at Road Atlanta\") and Sportscar365 (\"Maxson Takes Race 1 Win at Road Atlanta\"), Oct 1, 2026 (via web search; direct fetch of racing.porsche.com/sportscar365.com was blocked in this environment). Maxson passed Jeansonne for the lead with about 10 minutes left; contact between the two at Turn 7 during the move was reported under stewards' review, with no decision confirmed in sources found. Cole Kleck's car number for this race wasn't independently confirmed, so none is given. No finishers beyond 4th (Pro) or the named class winners (Pro-Am, Masters) could be confirmed." },
  { t:"road-atlanta", d:"2026-09-30", s:"vp", event:"Race 2 of 2",
    groups:[
      { h:"LMP3", order:[
        "1. #18 Forbush Performance — Jules Caranta",
        "2. #1 Gebhardt Intralogistics Motorsports — Oscar Tunjo",
        "3. Danny Soufi",
        "4. #2 Shopify Racing — Travis Hill",
        "5. #77 Forte Racing — Brian Thienes"
      ] },
      { h:"GSX", order:[
        "1. #8 RAFA Racing Toyota GR Supra GT4 EVO2 — Westin Workman",
        "2. #35 CarBahn Motorsports BMW M4 GT4 EVO — Courtney Crone",
        "3. #5 KMW Motorsports with TMR Engineering Porsche 718 GT4 RS Clubsport — Angus Rogers"
      ] }
    ],
    note:"Sources: Sportscar365 (\"Caranta, Workman Double Up to Conclude VPRC Season\") and SPEED SPORT (\"Caranta & Workman Complete Weekend Sweeps\"), Oct 2, 2026 (via web search; direct fetch was blocked in this environment). Caranta beat Tunjo by 2.031 seconds for his second straight win, a weekend sweep; both the LMP3 (Tunjo) and GSX (Workman) titles were already clinched in Race 1. Workman beat Crone by 9.424 seconds. Hill passed Thienes in Turn 1 after a restart to take 4th overall and the LMP3 Bronze Cup class win, capping their season-long fight. Soufi's car number/team for this race wasn't independently confirmed, so none is given. No finishers beyond 5th (LMP3) or 3rd (GSX) could be confirmed." },
  { t:"road-atlanta", d:"2026-09-30", s:"mx5", event:"Race 2 of 2",
    groups:[
      { h:"Championship", order:[
        "1. #42 PDR Racing — Parker DeLong",
        "2. Jeremy Fletcher"
      ] }
    ],
    note:"Sources: IMSA.com (\"DeLong Scores Win, Gossett Takes Mazda MX-5 Cup Championship at Michelin Raceway Road Atlanta\") and SPEED SPORT (\"DeLong Wins Dash, Gossett Wears Crown\" and \"Parker DeLong Claims Atlanta MX-5 Cup Glory\"), Oct 2, 2026 (via web search; direct fetch was blocked in this environment). DeLong passed Fletcher in Turn 1 on the final lap and won by 0.164 seconds. Bobby Gossett (#44 BSI Racing) finished 9th, enough to clinch the 2026 Whelen Mazda MX-5 Cup championship. Finishing positions 3rd-8th weren't confirmed in sources found, so they're left out." },
  { t:"road-atlanta", d:"2026-09-30", s:"carrera", event:"Race 2 of 2",
    groups:[
      { h:"Pro", order:[
        "1. #77 TOPP Racing — Tyler Maxson",
        "2. #24 Kellymoss — Aaron Jeansonne",
        "3. JDX Racing — Callum Hedge",
        "4. ACI Motorsports — Janne Stiak",
        "5. JTR Motorsports Engineering — Jared Thomas"
      ] },
      { h:"Pro-Am", order:[
        "1. Patrick Mulcahy"
      ] },
      { h:"Masters", order:[
        "1. #88 ACI Motorsports — Marco Cirone",
        "2. #53 JTR Motorsports Engineering — Rob Walker",
        "3. #45 Ruckus Racing — Scott Blind"
      ] }
    ],
    note:"Sources: GT REPORT (\"Porsche Carrera Cup NA Road Atlanta Race 2: Maxson Drives Away to Weekend Sweep\") and Sportscar365 (\"Maxson Sweeps Weekend; Cirone Clinches Masters Title\"), Oct 2, 2026 (via web search; direct fetch was blocked in this environment). Maxson led flag-to-flag for a weekend sweep, his eighth win of the season, 5.020 seconds ahead of Jeansonne. Mulcahy again raced unopposed in Pro-Am. Cirone beat Walker by 1.452 seconds in Masters; Blind completed that podium after an off-course excursion. No finishers beyond 5th (Pro) or 3rd (Masters) could be confirmed." },
  { t:"road-atlanta", d:"2026-09-30", s:"pilot", event:"FOX Factory 120",
    groups:[
      { h:"GS", order:[
        "1. #14 Circle H Racing Aston Martin Vantage AMR GT4 EVO — Thomas Merrill, Martin Sarukhanyan",
        "2. #46 TeamTGM Ford Mustang GT4 — Paul Holton, Matt Plumb",
        "3. #27 AutoTechnic Racing BMW M4 GT4 EVO — Austin Krainz, Stevan McAleer",
        "4. #95 Turner Motorsport BMW M4 GT4 EVO — Dillon Machavern, Luca Mars",
        "5. CarBahn Motorsports with Peregrine Racing — Cameron Shields, Steven Wetterau"
      ] },
      { h:"TCR", order:[
        "1. #33 Bryan Herta Autosport Hyundai Elantra N TCR — Mason Filippi, Bryson Morris",
        "2. #21 Victor Gonzalez Racing CUPRA Leon VZ TCR — William Tally, Caleb Bacon",
        "3. #56 Baker Racing Audi RS3 LMS TCR — Dean Baker, Kenny Riedmann"
      ] }
    ],
    note:"Sources: RACER (\"First-time winners wrap Michelin Pilot Challenge season at Road Atlanta\"), Frontstretch (\"Thomas Merrill, Martin Sarukhanyan Win FOX Factory 120\" and \"Consistency Brings The Grand Sport Title To AutoTechnic Racing\") and Sportscar365 (\"Circle H Wins, AutoTechnic Takes GS Title at Road Atlanta\"), Oct 2, 2026 (via web search; direct fetch was blocked in this environment). This is the season finale and runs GS and TCR together on one grid; the order above is each class's own running order, not the combined overall order. Merrill/Sarukhanyan passed Filippi's TCR-class Hyundai for the race lead with 13 minutes left and won their first Pilot Challenge race by 2.339 seconds. Krainz/McAleer clinched the 2026 GS title without winning a race this season; Filippi/Morris clinched the TCR title." },
  { t:"road-atlanta", d:"2026-09-30", s:"weathertech", event:"Motul Petit Le Mans",
    groups:[
      { h:"GTP", order:[
        "1. #6 Porsche Penske Motorsport Porsche 963 \u2014 Laurens Vanthoor, Kevin Estre, Matt Campbell",
        "2. #24 BMW M Team WRT BMW M Hybrid V8 \u2014 Sheldon van der Linde, Dries Vanthoor, Robin Frijns",
        "3. #40 Cadillac Wayne Taylor Racing Cadillac V-Series.R \u2014 Jordan Taylor, Louis Deletraz, Colton Herta"
      ] },
      { h:"LMP2", order:[
        "1. #04 CrowdStrike Racing by APR ORECA LMP2 07 \u2014 Alex Quinn, George Kurtz, Toby Sowery",
        "2. #43 Inter Europol Competition ORECA LMP2 07 \u2014 Tom Dillmann, Jeremy Clarke, Bijoy Garg"
      ] },
      { h:"GTD PRO", winner:"#68 Car Blanche Aston Martin Vantage GT3 Evo \u2014 Mattia Drudi, Valentin Hasse Clot, Marco Sorensen",
        gap:"Car Blanche's first GTD PRO win, in its first Endurance Cup start in the class.",
        podium:["#1 Paul Miller Racing BMW M4 GT3 EVO \u2014 Neil Verhagen, Connor De Phillippi (3rd, enough to clinch the class title)"] },
      { h:"GTD", winner:"#57 Winward Racing Mercedes-AMG GT3 \u2014 Russell Ward, Philip Ellis, Indy Dontje",
        gap:"Pole to win; Ward and Ellis took a third straight GTD title." }
    ],
    note:"Source: IMSA.com race recaps (Oct 3 and Oct 4, 2026) plus NBC Sports. 10-hour race, season finale. GTP: Vanthoor passed Earl Bamber's #31 Cadillac for the lead with 49 minutes left and won by 1.205 s over van der Linde; the #40 took the last podium place on the final lap, the pole-sitting #60 Acura dropped to 6th after a late energy stop. LMP2: Quinn held off Dillmann by 0.666 s. Only the positions IMSA's recaps name are listed; the rest of the GTD PRO and GTD podiums were not in the sources." },
  { t:"barber", d:"2026-09-25", s:"gtwca", event:"GT World Challenge America at Barber",
    groups:[
      { h:"Pro", winner:"#12 AF Corse USA Ferrari 296 GT3 EVO \u2014 Matias Perez Companc, Frederik Schandorff",
        gap:"Won the 3-hour race (125 laps, 3:00:36.357) after taking the combined qualifying top spot too." }
    ],
    note:"Source: gt-world-challenge-america.com race results (Barber, 2026), read Oct 16, 2026. The site's round page lists only each session's top car, so only the overall (Pro) winner is shown; other classes and the rest of the order were not confirmed." },
  { t:"indianapolis", d:"2026-10-07", s:"gtwca", event:"Indianapolis 8 Hour",
    groups:[
      { h:"Pro-Am (overall winner)", winner:"#32 GMG Racing Porsche 911 GT3 R \u2014 Kyle Washington, Riccardo Pera, Ayhancan G\u00fcven",
        gap:"Won overall by 56 seconds, the largest margin in the history of the Indianapolis 8 Hour. Clinched the Pro-Am drivers' title for Washington and the teams' title for GMG Racing.",
        podium:["#69 Archangel Motorsports McLaren 720S GT3 (2nd in class and overall)"] },
      { h:"Pro", winner:"#29 Turner Motorsport BMW M4 GT3 EVO \u2014 Justin Rothberg, Connor De Phillippi, Robby Foley",
        gap:"Foley passed the #12 AF Corse USA Ferrari for the lead with 1h22 left and clinched the Pro title for Foley and Rothberg." },
      { h:"Am", winner:"#11 MAD Joker Racing Mercedes-AMG GT3 EVO",
        gap:"Held off the #163 AF Corse USA Ferrari 296 GT3 EVO (2nd); Scuderia Corsa was 3rd. AF Corse USA's Jay Schreibman took the Am title.",
        podium:[] }
    ],
    note:"Sources: RACER race report (Oct 11, 2026) and gt-world-challenge-america.com results (winner of the race and the Pro superpole, driver names as listed there). Double-points finale. Other positions in each class were not confirmed, so none are listed." },
  { t:"indianapolis", d:"2026-10-07", s:"gt4a", event:"Pirelli GT4 America season finale, Race 2 (Oct 11)",
    groups:[
      { h:"Silver", winner:"#68 RAFA Racing Team Toyota GR Supra GT4 — Tyler Gonzalez, Westin Workman",
        gap:"Their second win of the weekend, but the title went to RS1's Luca Mars and Spencer Pumpelly by one point.", podium:[] },
      { h:"Pro-Am", winner:"#39 Dome Motorsport Mercedes-AMG GT4 — Allen Patten, Marc Miller",
        gap:"Patten passed NOLASPORT's Matt Travis with four minutes left.", podium:[] },
      { h:"Am", winner:"Laura Hayes",
        gap:"Frankie Muniz and Tyler Stone (#30 TechSport Racing Ford Mustang GT4) took the Am title.", podium:[] }
    ],
    note:"Source: SRO America's season-finale release (published on racer.com, Oct 11, 2026). Only class winners were stated; Laura Hayes' car number and co-driver were not given, and Race 1 results were not confirmed, so they are left out." },
  { t:"indianapolis", d:"2026-10-07", s:"gta", event:"GT America season finale, Race 2 (Oct 11)",
    groups:[
      { h:"SRO3", winner:"#100 Risi Competizione Maserati MC20 GT2 — Peter Dempsey",
        gap:"A weekend sweep on Maserati's GT America debut; champion Memo Gidley (#56 SKI Autosports Audi) ran second.", podium:[] },
      { h:"GT4", winner:"Damir Hot", gap:"From pole, sweeping the weekend; Craig Lumsden took the GT4 title.", podium:[] },
      { h:"Cup", winner:"David Lecko", gap:"Unopposed, closing out his Cup title season.", podium:[] }
    ],
    note:"Source: SRO America's season-finale release (published on racer.com, Oct 11, 2026). Positions below the winners were not stated, so none are listed." },
  { t:"indianapolis", d:"2026-10-07", s:"tca", event:"TC America season finale, Race 2 (Oct 11)",
    groups:[
      { h:"TC", order:[
        "1. #4 JMF Motorsports Toyota GR Corolla TC — Braydon Arthur",
        "2. #78 Ricca Autosport Hyundai Elantra N1 TC Evo — Matan Rosenberg",
        "3. #77 Ricca Autosport Hyundai Elantra N1 TC Evo — André Castro"
      ] }
    ],
    note:"Run in the rain. Arthur swept the weekend and clinched the 2026 title; Castro is vice-champion. Source: SRO America's season-finale release (published on racer.com, Oct 11, 2026); places below third were not given." },
  { t:"laguna-seca", d:"2026-09-06", s:"indycar", event:"Mission Foods Grand Prix of Monterey",
    groups:[
      { h:"Race", order:[
        "1. Scott McLaughlin (Team Penske)",
        "2. Kyle Kirkwood (Andretti Global)",
        "3. Alexander Rossi (Ed Carpenter Racing)",
        "4. Felix Rosenqvist (Meyer Shank Racing w/ Curb Agajanian)",
        "5. David Malukas (Team Penske)",
        "6. Christian Lundgaard (Arrow McLaren)",
        "7. Marcus Armstrong (Meyer Shank Racing w/ Curb Agajanian)",
        "8. Alex Palou (Chip Ganassi Racing)",
        "9. Marcus Ericsson (Andretti Global)"
      ] }
    ],
    note:"Source: INDYCAR.com \"Instant Recall\" (Sep 7, 2026). The 2026 season finale; McLaughlin led 87 of 95 laps from pole for his first win in 36 races, Kirkwood was 1.3739 s behind. Alex Palou's 8th place was enough: he had already clinched his fourth straight championship. Scott Dixon finished 17th in his last race with Chip Ganassi Racing. 10th place was not in the source. d is the race day (Sunday)." },
  { t:"martinsville", d:"2026-10-30", s:"trucks", race:"Race - Craftsman Truck Series", event:"Black's Tire 200 presented by Down East Heating & Air Conditioning",
    groups:[
      { h:"Race", order:[
        "1. #38 Chandler Smith (Front Row Motorsports)",
        "2. #99 Ben Rhodes (ThorSport Racing)",
        "3. #34 Layne Riggs (Front Row Motorsports)",
        "4. #88 Ty Majeski (ThorSport Racing)",
        "5. #77 Tristan McKee (Spire Motorsports)",
        "6. #44 Andres Perez De Lara (Niece Motorsports)",
        "7. #18 Tyler Ankrum (McAnally Hilgemann Racing)",
        "8. #17 Giovanni Ruggiero (TRICON Garage)",
        "9. #5 William Sawalich (TRICON Garage)",
        "10. #91 Christian Eckes (McAnally Hilgemann Racing)",
        "11. #9 Grant Enfinger (CR7 Motorsports)",
        "12. #12 Brenden Queen (Kaulig Racing)",
        "13. #98 Jake Garcia (ThorSport Racing)",
        "14. #11 Kaden Honeycutt (TRICON Garage)",
        "15. #19 Daniel Hemric (McAnally Hilgemann Racing)",
        "16. #62 Kasey Kleyn (Halmar Friesen Racing)",
        "17. #14 Mini Tyrrell (Kaulig Racing)",
        "18. #15 Tanner Gray (TRICON Garage)",
        "19. #45 Landen Lewis (Niece Motorsports)",
        "20. #10 Corey LaJoie (Kaulig Racing)",
        "21. #81 Kris Wright (McAnally Hilgemann Racing)",
        "22. #13 Cole Butcher (ThorSport Racing)",
        "23. #76 Spencer Boyd (Freedom Racing Enterprises)",
        "24. #1 Gavan Boschele (TRICON Garage)",
        "25. #33 Frankie Muniz (Team Reaume)",
        "26. #22 Josh Reaume (Team Reaume)",
        "27. #42 Tyler Reif (Niece Motorsports)",
        "28. #69 Tyler Tomassi (Motorsports Business Management)",
        "29. #25 Carson Ferguson (Kaulig Racing)",
        "30. #52 Stewart Friesen (Halmar Friesen Racing)",
        "31. #56 Timmy Hill (Hill Motorsports)",
        "32. #90 Justin S Carroll (Terry Carroll Motorsports)",
        "33. #7 Sammy Smith (Spire Motorsports)",
        "34. #16 Justin Haley (Kaulig Racing)",
        "35. #2 Monty Tipton (Team Reaume)",
        "36. #4 Conner Jones (Niece Motorsports)"
      ] }
    ],
    note:"(automatic update) Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day 2026-10-30." },
  { t:"martinsville", d:"2026-10-30", s:"oreilly", race:"Race - O'Reilly Auto Parts Series", event:"National Debt Relief 250",
    groups:[
      { h:"Race", order:[
        "1. #1 Carson Kvapil (JR Motorsports)",
        "2. #7 Justin Allgaier (JR Motorsports)",
        "3. #17 Corey Day (Hendrick Motorsports)",
        "4. #20 Brandon Jones (Joe Gibbs Racing)",
        "5. #41 Sam Mayer (Haas Factory Team)",
        "6. #00 Sheldon Creed (Haas Factory Team)",
        "7. #8 Sammy Smith (JR Motorsports)",
        "8. #18 William Sawalich (Joe Gibbs Racing)",
        "9. #19 Brent Crews (Joe Gibbs Racing)",
        "10. #54 Taylor Gray (Joe Gibbs Racing)",
        "11. #39 Ryan Sieg (RSS Racing)",
        "12. #24 Harrison Burton (Sam Hunt Racing)",
        "13. #27 Jeb Burton (Jordan Anderson Racing Bommarito Autosport)",
        "14. #87 Lee Pulliam (Peterson Racing Group)",
        "15. #99 Parker Retzlaff (Viking Motorsports)",
        "16. #88 Rajah Caruth (JR Motorsports)",
        "17. #96 Anthony Alfredo (Viking Motorsports)",
        "18. #45 Lavar Scott (Alpha Prime Racing)",
        "19. #48 Patrick Staropoli (Big Machine Racing)",
        "20. #44 Brennan Poole (Alpha Prime Racing)",
        "21. #28 Kyle Sieg (RSS Racing)",
        "22. #92 Alex Labbe (DGM Racing x JIM)",
        "23. #53 Carson Ware (Joey Gase Motorsports)",
        "24. #07 Josh Bilicki (SS GreenLight Racing)",
        "25. #55 Joey Gase (Joey Gase Motorsports)",
        "26. #35 Justin S Carroll (Joey Gase Motorsports)",
        "27. #42 Baltazar Leguizamón (Young's Motorsports)",
        "28. #47 Dawson Cram (Mike Harmon Racing)",
        "29. #51 Jeremy Clements (Jeremy Clements Racing)",
        "30. #2 Jesse Love (Richard Childress Racing)",
        "31. #21 Austin Hill (Richard Childress Racing)",
        "32. #26 Dean Thompson (Sam Hunt Racing)",
        "33. #31 Blaine Perkins (Jordan Anderson Racing Bommarito Autosport)",
        "34. #32 Daniel Dye (Jordan Anderson Racing Bommarito Autosport)",
        "35. #0 Garrett Smithley (SS GreenLight Racing)",
        "36. #91 Mason Maggio (DGM Racing x JIM)",
        "37. #38 Patrick Emerling (RSS Racing)",
        "38. #02 Ryan Ellis (Young's Motorsports)"
      ] }
    ],
    note:"(automatic update) Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day 2026-10-31." },
  { t:"homestead-miami", d:"2026-11-06", s:"trucks", race:"Race - Craftsman Truck Series", event:"NASCAR CRAFTSMAN Truck Series Championship Race",
    groups:[
      { h:"Race", order:[
        "1. #11 Kaden Honeycutt (TRICON Garage)",
        "2. #91 Christian Eckes (McAnally Hilgemann Racing)",
        "3. #19 Daniel Hemric (McAnally Hilgemann Racing)",
        "4. #88 Ty Majeski (ThorSport Racing)",
        "5. #52 Stewart Friesen (Halmar Friesen Racing)",
        "6. #1 Corey Heim (TRICON Garage)",
        "7. #38 Chandler Smith (Front Row Motorsports)",
        "8. #98 Jake Garcia (ThorSport Racing)",
        "9. #9 Grant Enfinger (CR7 Motorsports)",
        "10. #10 Corey LaJoie (Kaulig Racing)",
        "11. #17 Giovanni Ruggiero (TRICON Garage)",
        "12. #20 Mason Massey (McAnally Hilgemann Racing)",
        "13. #99 Ben Rhodes (ThorSport Racing)",
        "14. #45 Landen Lewis (Niece Motorsports)",
        "15. #25 Parker Kligerman (Kaulig Racing)",
        "16. #7 Connor Mosack (Spire Motorsports)",
        "17. #2 Timmy Hill (Team Reaume)",
        "18. #4 Connor Hall (Niece Motorsports)",
        "19. #16 Justin Haley (Kaulig Racing)",
        "20. #12 Brenden Queen (Kaulig Racing)",
        "21. #42 Tyler Reif (Niece Motorsports)",
        "22. #13 Cole Butcher (ThorSport Racing)",
        "23. #14 Mini Tyrrell (Kaulig Racing)",
        "24. #81 Kris Wright (McAnally Hilgemann Racing)",
        "25. #66 Matt Crafton (ThorSport Racing)",
        "26. #5 Spencer Davis (TRICON Garage)",
        "27. #15 Tanner Gray (TRICON Garage)",
        "28. #33 Frankie Muniz (Team Reaume)",
        "29. #62 Leland Honeyman (Halmar Friesen Racing)",
        "30. #76 Spencer Boyd (Freedom Racing Enterprises)",
        "31. #22 Clayton Green (Team Reaume)",
        "32. #34 Layne Riggs (Front Row Motorsports)",
        "33. #44 Andres Perez De Lara (Niece Motorsports)",
        "34. #18 Tyler Ankrum (McAnally Hilgemann Racing)",
        "35. #77 Nicholas Sanchez (Spire Motorsports)"
      ] }
    ],
    note:"(automatic update) Source: NASCAR race data (cf.nascar.com, the files nascar.com race pages use), full classification of the race, race day 2026-11-06." },
  { t:"las-vegas", d:"2026-11-19", s:"f1academy", race:"Reverse Grid Race - F1 Academy", event:"F1 Academy: Reverse Grid Race (Las Vegas Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #12 Alba Larsen (MP Motorsport)",
        "2. #21 Alisha Palmowski (Campos Racing)",
        "3. #4 Megan Bruce (Campos Racing)",
        "4. #95 Jade Jacquet (ART Grand Prix)",
        "5. #28 Ella Stevens (Rodin Motorsport)",
        "6. #18 Rafaela Ferreira (Campos Racing)",
        "7. #9 Payton Westcott (PREMA Racing)",
        "8. #19 Natalia Granada (PREMA Racing)",
        "9. #32 Esmee Kosterman (MP Motorsport)",
        "10. #20 Ella Lloyd (Rodin Motorsport)",
        "11. #10 Luna Fluxa Cross (Hitech)",
        "12. #55 Ava Dobson (Hitech)",
        "13. #91 Kaylee Countryman (ART Grand Prix)",
        "14. #3 Nina Gademan (MP Motorsport) (DNF)",
        "15. #56 Rachel Robertson (Hitech) (DNF)",
        "16. #5 Emma Felbermayr (Rodin Motorsport) (DNF)",
        "17. #14 Lisa Billard (ART Grand Prix) (DNF)",
        "18. #8 Mathilda Paatz (PREMA Racing) (DNF)"
      ] }
    ],
    note:"Sources: f1academy.com report \"Reverse Grid Race: Larsen charges from ninth to claim second victory of 2026 in Las Vegas\" (positions 1-8 and race detail), motorsport.com full F1 Academy Las Vegas 2026 Reverse Grid Race classification (car numbers, teams and positions 9-18; Granada classified 8th after a 5-second penalty)." },
  { t:"las-vegas", d:"2026-11-19", s:"f1academy", race:"Feature Race - F1 Academy", event:"F1 Academy: Feature Race (Las Vegas Grand Prix)",
    groups:[
      { h:"Race", order:[
        "1. #21 Alisha Palmowski (Campos Racing)",
        "2. #12 Alba Larsen (MP Motorsport)",
        "3. #3 Nina Gademan (MP Motorsport)",
        "4. #4 Megan Bruce (Campos Racing)",
        "5. #5 Emma Felbermayr (Rodin Motorsport)",
        "6. #10 Luna Fluxa Cross (Hitech)",
        "7. #95 Jade Jacquet (ART Grand Prix)",
        "8. #55 Ava Dobson (Hitech)",
        "9. #9 Payton Westcott (PREMA Racing)",
        "10. #8 Mathilda Paatz (PREMA Racing)",
        "11. #28 Ella Stevens (Rodin Motorsport)",
        "12. #18 Rafaela Ferreira (Campos Racing) (5s penalty)",
        "13. #56 Rachel Robertson (Hitech)",
        "14. #91 Kaylee Countryman (ART Grand Prix) (5s penalty)",
        "15. #32 Esmee Kosterman (MP Motorsport) (+1 lap)",
        "16. #14 Lisa Billard (ART Grand Prix) (DNF)",
        "17. #20 Ella Lloyd (Rodin Motorsport) (DNF)",
        "18. #19 Natalia Granada (PREMA Racing) (DNF)"
      ] }
    ],
    note:"Sources: motorsport.com full F1 Academy Las Vegas 2026 Feature Race (RACE2) classification, cross-checked against autosport.com's identical RACE2 classification; Pit Debrief race report \"F1 Academy 2026 Las Vegas GP Feature Race Report\" (confirms Palmowski/Larsen/Gademan podium, retirements and the Ferreira/Countryman 5-second penalties)." },
  { t:"adelaide-parklands", d:"2026-11-26", s:"gtwcau", race:"Race 1 - GT World Challenge Australia", event:"bp Adelaide Grand Final: GT World Challenge Australia Race 1",
    groups:[
      { h:"Pro-Am", order:[
        "1. #92 Earl Bamber Motorsport Porsche 992 GT3R EVO — Laurin Heinrich, Yasser Shahin",
        "2. #268 Team BRM Audi R8 LMS EVO II — Alex Peroni, Mark Rosser",
        "3. #181 OnlyFans Racing Ferrari 296 GT3 — William Davison, Renee Gracie",
        "4. #23 Zagame Autosport Ferrari 296 GT3 — Josh Buchan, Cameron Campbell",
        "5. #26 Arise Racing GT Ferrari 296 GT3 — Jaxon Evans, Elliott Schutte",
        "6. #1 Melbourne Performance Centre Audi R8 LMS EVO II — Frederic Vervisch, Brad Schumacher",
        "7. #66 Tigani Motorsport Mercedes-AMG GT3 EVO — Scott Andrews, Paul Lucchitti"
      ] },
      { h:"Am", winner:"#45 RAM Motorsport / GWR Australia Mercedes-AMG GT3 EVO — Michael Sheargold, Brett Hobson",
        gap:"Class win (one of two Am entries)." },
      { h:"Trophy", winner:"#24 Melbourne Performance Centre Audi R8 LMS EVO II — Hamish Fitzsimmons, Paul Stokell",
        gap:"Class win; SportsCar365 reports this also clinches the season Trophy-class title for Stokell." }
    ],
    note:"Sources: SportsCar365 (\"Heinrich, Shahin Win Opening Race in Adelaide\", read in full) and Speedcafe/GT REPORT race-report snippets, Nov 28 2026 (via web search; direct fetch of speedcafe.com, gt-report.com, gt-world-challenge-australia.com and velocitynews.co.nz was blocked in this environment). Heinrich took over the #92 Porsche during the pit-stop cycle and led to the flag; the race ended under a late safety car after the Trophy-class #62 Wallis Motorsport Porsche crashed. No finishers beyond 7th (all Pro-Am) could be confirmed from the sources found; the Am and Trophy class results above are the only sub-class placings the reports state." },
  { t:"lusail", d:"2026-11-27", s:"f2", race:"Sprint Race - FIA Formula 2", event:"Qatar Grand Prix: F2 Sprint Race",
    groups:[
      { h:"Race", order:[
        "1. #14 Martinius Stenshorne (Rodin Motorsport)",
        "2. #2 Joshua Duerksen (Invicta Racing)",
        "3. #5 Noel Leon (Campos Racing)",
        "4. #6 Nikola Tsolov (Campos Racing)",
        "5. #15 Alexander Dunne (Rodin Motorsport)",
        "6. #10 Oliver Goethe (MP Motorsport)",
        "7. #9 Gabriele Mini (MP Motorsport)",
        "8. #23 Rafael Villagomez (Van Amersfoort Racing)",
        "9. #8 Roman Bilinski (DAMS Lucas Oil)",
        "10. #7 Dino Beganovic (DAMS Lucas Oil)"
      ] }
    ],
    note:"Sources: formula1.com report \"Stenshorne dominates in Qatar to mark Formula 2's 250th race\" (positions 1-8, race detail); Motorsport Week's race report and results table, cross-checked against Pit Debrief's race report (positions 9-10, retirements), Nov 28 2026 (via web search; direct fetch of motorsportweek.com, pitdebrief.com, racingnews365.com and fiaformula2.com was blocked in this environment). Stenshorne started from reverse-grid pole and won by more than 10 seconds, managing the start and two Safety Car restarts. Freddie Slater (standing in for Rafael Camara, called up by Haas-Ferrari for F1's final two rounds) ran as high as 3rd on his F2 debut before retiring with a technical problem; Mari Boya's car brought an earlier Safety Car on lap 6 with a suspected technical issue. Only the top 10 could be confirmed from sources reachable in this environment; positions 11 onward are not listed here." },
  { t:"adelaide-parklands", d:"2026-11-26", s:"gtwcau", race:"Race 2 - GT World Challenge Australia", event:"bp Adelaide Grand Final: GT World Challenge Australia Race 2",
    groups:[
      { h:"Pro-Am", order:[
        "1. #26 Arise Racing GT Ferrari 296 GT3 — Jaxon Evans, Elliott Schutte",
        "2. #44 Tigani Motorsport Mercedes-AMG GT3 EVO — Brendon Leitch, Sergio Pires",
        "3. #1 Melbourne Performance Centre Audi R8 LMS EVO II — Frederic Vervisch, Brad Schumacher",
        "4. #268 Team BRM Audi R8 LMS EVO II — Alex Peroni, Mark Rosser",
        "5. #92 Earl Bamber Motorsport Porsche 992 GT3R EVO — Laurin Heinrich, Yasser Shahin"
      ] },
      { h:"Am", winner:"#47 Tigani Motorsport Mercedes-AMG GT3 EVO — James Koundouris, Theo Koundouris",
        gap:"Class win." },
      { h:"Trophy", winner:"#24 Melbourne Performance Centre Audi R8 LMS EVO II — Hamish Fitzsimmons, Paul Stokell",
        gap:"Class win; finished 5th outright." }
    ],
    note:"Sources: SportsCar365 \"Schumacher Champion as Arise Ferrari Wins Adelaide Finale\" (read in full; drivers, teams, gaps, safety cars, penalties, championship outcome) and a GT REPORT headline confirming the same race winners, Nov 29 2026 (via web search; direct fetch of speedcafe.com, gt-report.com, dailysportscar.com, pitdebrief.com, gt-world-challenge-australia.com and velocitynews.co.nz was blocked in this environment). The report named the top 6 finishers overall (by team/drivers, not always by car number) plus the Am class winner; car numbers above are matched from the weekend's own published entry list (data/entries.js), which also confirms the Pro-Am/Am/Trophy class of each of those cars -- the Pro-Am order follows directly from the overall order once the one Trophy car among them (5th outright) is set aside. Evans/Schutte won by 2.8 seconds over Leitch/Pires, who held off Schumacher/Vervisch; two Safety Cars (Chris van der Drift stopped at the pit exit, then Cameron Campbell got stuck after contact with Shahin). Renee Gracie's car took a penalty for an unsafe release and John-Paul Drake spun the sister #666 Team BRM Audi. Schumacher/Vervisch's third place overturned a 1-point deficit to Rosser/Peroni to win the title, Schumacher's second in a row. Only the top 6 cars outright (plus the Am class winner) could be confirmed; the rest of the 19-car field is not listed here." },
  { t:"lusail", d:"2026-11-27", s:"f2", race:"Feature Race - FIA Formula 2", event:"Qatar Grand Prix: F2 Feature Race",
    groups:[
      { h:"Race", order:[
        "1. #15 Alexander Dunne (Rodin Motorsport)",
        "2. #5 Noel Leon (Campos Racing)",
        "3. #10 Oliver Goethe (MP Motorsport)",
        "4. Ritomo Miyata (Hitech TGR)",
        "5. #9 Gabriele Mini (MP Motorsport)",
        "6. #6 Nikola Tsolov (Campos Racing)",
        "7. Laurens van Hoepen (TRIDENT)",
        "8. Kush Maini (ART Grand Prix)",
        "9. #2 Joshua Duerksen (Invicta Racing)",
        "10. Sebastian Montoya (Prema Racing)"
      ] }
    ],
    note:"Sources: Pit Debrief's feature race results page and race report, cross-checked against Motorsport Week, RacingNews365 and GPblog race reports, Nov 29 2026 (via web search; direct fetch of pitdebrief.com, motorsportweek.com, racingnews365.com and fiaformula2.com was blocked in this environment). The race was red-flagged on lap 11 of the scheduled 32 after Rafael Villagomez crashed at the final corner, and was not restarted. Pole-sitter Ugo Ugochukwu crossed the line 7th but a post-race 10-second penalty for forcing Montoya off track dropped him to 12th, already reflected in the order above. Dunne's win takes him to the top of the standings, 6 points clear of Tsolov, heading into the Abu Dhabi finale. Only the top 10 (points-paying) positions could be confirmed from sources reachable in this environment; positions 11 onward are not listed here." },
  { t:"yas-marina", d:"2026-12-04", s:"f2", race:"Sprint Race - FIA Formula 2", event:"Abu Dhabi Grand Prix: F2 Sprint Race",
    groups:[
      { h:"Race", order:[
        "1. #7 Dino Beganovic (DAMS Lucas Oil)",
        "2. #9 Gabriele Mini (MP Motorsport)",
        "3. #5 Noel Leon (Campos Racing)",
        "4. #6 Nikola Tsolov (Campos Racing)",
        "5. #2 Joshua Duerksen (Invicta Racing)",
        "6. #15 Alexander Dunne (Rodin Motorsport)",
        "7. #1 Freddie Slater (Invicta Racing)",
        "8. #10 Oliver Goethe (MP Motorsport)",
        "9. #24 Laurens van Hoepen (TRIDENT)",
        "10. #12 Mari Boya (Prema Racing)",
        "11. #3 Ritomo Miyata (Hitech TGR)",
        "12. #4 Roman Bilinski (Hitech TGR)",
        "13. #8 Sebastian Montoya (DAMS Lucas Oil)",
        "14. #14 Martinius Stenshorne (Rodin Motorsport)",
        "15. #16 Tuukka Taponen (ART Grand Prix)",
        "16. #17 Tasanapol Inthraphuvasak (ART Grand Prix)",
        "17. #20 Emerson Fittipaldi Jr. (AIX Racing)",
        "18. #11 Nicola Lacorte (Prema Racing)",
        "19. #25 John Bennett (TRIDENT)",
        "20. #23 Rafael Villagomez (Van Amersfoort Racing)",
        "21. #21 Nicolás Pino (AIX Racing) (DNF)",
        "22. #22 Ugo Ugochukwu (Van Amersfoort Racing) (DNF)"
      ] }
    ],
    note:"Sources: motorsport.com's FIA F2 2026 Yas Marina results page (fetched directly, its full Race 1/Sprint classification table: positions, car numbers, drivers, teams, laps and gaps) for the complete finishing order; cross-checked for the headline facts -- Beganovic passing Mini and then Leon late in the race to win by 1.4 seconds, Tsolov's fourth place plus a fastest-lap bonus point, and a post-race penalty for Freddie Slater that promoted Dunne from 7th to 6th (already reflected in the order above) -- against web-search summaries of fiaformula2.com's own race report and racingnews365.com's and Yahoo Sports' results pages (direct fetch of those blocked in this environment), the same sources already used for this race in data/watch.js. The resulting championship points, Dunne 222 and Tsolov 219 (data/standings.js, automatic update from www.fiaformula2.com, read 2026-12-05), match the arithmetic of 3 points for Dunne's sixth and 6 points (5 plus the fastest-lap bonus) for Tsolov's fourth, confirming the classification; Sunday's title-deciding Feature Race grid (Slater pole, Dunne 3rd, Tsolov 7th) was set by Friday's qualifying and is unaffected by this race. Pino (AIX Racing, standing in for Cian Shields for the last two rounds, per Emol/Autocosmos) and Ugochukwu (Van Amersfoort Racing) are shown as the source's own table lists them, one lap down and retired respectively; no cause was found for either beyond the table itself. Full names for positions 15-22 cross-checked against formulascout.com's, pitdebrief.com's and Wikipedia's 2026 F2 driver announcements (Tasanapol Inthraphuvasak, Nicolás Pino, Emerson Fittipaldi Jr., Nicola Lacorte)." },
  { t:"yas-marina", d:"2026-12-04", s:"f2", race:"Feature Race - FIA Formula 2", event:"Abu Dhabi Grand Prix: F2 Feature Race",
    groups:[
      { h:"Race", order:[
        "1. #22 Ugo Ugochukwu (Van Amersfoort Racing)",
        "2. #15 Alexander Dunne (Rodin Motorsport)",
        "3. #7 Dino Beganovic (DAMS Lucas Oil)",
        "4. #25 John Bennett (TRIDENT)",
        "5. #24 Laurens van Hoepen (TRIDENT)",
        "6. #5 Noel Leon (Campos Racing)",
        "7. #17 Tasanapol Inthraphuvasak (ART Grand Prix)",
        "8. #3 Ritomo Miyata (Hitech TGR)",
        "9. #8 Sebastian Montoya (DAMS Lucas Oil)",
        "10. #1 Freddie Slater (Invicta Racing)",
        "11. #23 Rafael Villagomez (Van Amersfoort Racing)",
        "12. #14 Martinius Stenshorne (Rodin Motorsport)",
        "13. #2 Joshua Duerksen (Invicta Racing)",
        "14. #9 Gabriele Mini (MP Motorsport)",
        "15. #11 Nicola Lacorte (Prema Racing)",
        "16. #20 Emerson Fittipaldi Jr. (AIX Racing)",
        "17. #21 Nicolás Pino (AIX Racing)",
        "18. #4 Roman Bilinski (Hitech TGR)"
      ] }
    ],
    note:"Sources: Motorsport Week's race-results table (\"F2 2026 Abu Dhabi GP - Feature Race Results\", positions 1-12 with gaps) cross-checked against GPBlog's full-results report (positions 13-18, agreeing with Motorsport Week where they overlap at 12th) and the race report itself (\"Alex Dunne claims 2026 F2 title as Ugochukwu wins Abu Dhabi Feature\"), plus Sky Sports, Autosport and Asian Motorsport's reports for the headline facts, Dec 6 2026 (via web search; direct fetch of motorsport.com, motorsportweek.com, racingnews365.com, gpblog.com, autosport.com, skysports.com and fiaformula2.com was blocked in this environment). Alex Dunne crossed the line first and led by roughly 3.2 seconds entering the final lap, but a 5-second penalty for repeated track-limits breaches dropped him to 2nd, 1.4 seconds behind race winner Ugo Ugochukwu (his maiden F2 win); Dino Beganovic completed the podium. Title rival Nikola Tsolov's championship bid ended at Turn 1 on lap 1, when he was collected by Mari Boya's car and sustained race-ending damage; neither driver was further sanctioned by the stewards. The race was later red-flagged (sources differ on the exact lap, lap 7 or 8) after Tuukka Taponen's car suffered an engine failure; Oliver Goethe also retired with a mechanical problem. Dunne's 2nd place, plus Tsolov's retirement, clinched the drivers' title for Dunne, the first Irish F2 champion -- confirmed by the updated standings in data/standings.js (Dunne 237, Tsolov 220, read from fiaformula2.com Dec 6 2026). Car numbers above are carried over from this same weekend's F2 Sprint Race entry already in this file (the grid is unchanged race to race); that entry's sources already verified them against the published entry list. Positions 19-22 (Taponen, Goethe, Tsolov and Boya, all retirements) could not be placed in a confirmed relative order from the sources found, so are left out rather than guessed." },
];

const HEADLINES = [
  ["portimao|2026-11-20|motogp|", [
    "Bezzecchi dropped to fifth on the opening lap, then passed Fernandez and Martin for the lead on lap 15.",
    "Aprilia swept the podium: Bezzecchi beat Martin by 3.8 seconds and Fernandez by 5.7 seconds.",
    "Marc Marquez needed only a top-nine finish to clinch the title and brought his bike home eighth.",
    "It is Marquez's eighth premier-class title, level with Giacomo Agostini for the most ever, and his tenth world championship overall."
  ], "Autosport"],
  ["adelaide-parklands|2026-11-26|gtwcau|Race 2 - GT World Challenge Australia", [
    "Jaxon Evans and Elliott Schutte's Ferrari won by 2.8 seconds for their first victory of the season.",
    "Brad Schumacher's third place overturned a one-point deficit to beat Mark Rosser to the title, his second championship in a row.",
    "Two safety cars were needed: one after Chris van der Drift stopped at the pit exit, another after Cameron Campbell got stuck following contact with Yasser Shahin.",
    "Rosser closed to within two seconds of Schumacher after the restart but ran out of laps to complete the comeback."
  ], "SportsCar365"],
  ["las-vegas|2026-11-19|f1|", [
    "Max Verstappen won from pole, beating Lando Norris by just 0.639 seconds with Oscar Piastri third.",
    "A safety car came out after Sergio Perez spun Rafael Camara, damaging his suspension.",
    "Lewis Hamilton and Charles Leclerc each took a 10-second penalty, Hamilton for leaving the track in a move on Norris and Leclerc for colliding with Hamilton; they finished 7th and 10th.",
    "George Russell locked up and hit the wall late while attacking for a higher spot, dropping him to 9th at the flag."
  ], "Autosport"],
  ["adelaide-parklands|2026-11-26|gtwcau|Race 1 - GT World Challenge Australia", [
    "Laurin Heinrich and Yasser Shahin's #92 Porsche took the lead during the mandatory pit-stop cycle and held on to win.",
    "A safety car was needed after Graeme Dowsett and Nathan Halstead crashed at the same corner; racing resumed with 35 minutes left.",
    "The race finished under safety car after Jack Wallis crashed heavily in the closing minutes.",
    "Because the winning Porsche's drivers were ineligible for points, Mark Rosser took the maximum score and led Brad Schumacher by one point into the title-deciding final race."
  ], "SportsCar365"],
  ["valencia|2026-11-27|motogp|", [
    "Raul Fernandez passed Marc Marquez at the end of lap two and held on to win by just over two seconds, denying Marquez a win in his farewell race.",
    "Marquez retired from MotoGP after the race, having already clinched a record-equalling eighth premier-class title the previous weekend in Portugal.",
    "Pedro Acosta took third for the podium in his last race with KTM before he moves to the Ducati factory team for 2027.",
    "It was also the final Grand Prix of MotoGP's 1000cc, Michelin-tyre era, with new technical rules due in 2027."
  ], "Reuters, The Race, Autoracing1"],
  ["lusail|2026-11-27|f1|", [
    "George Russell led from pole, but debris trapped under his car's floor cost him a slow final pit stop and the lead to teammate Kimi Antonelli.",
    "Antonelli went on to win by 31.476 seconds, his tenth win of the season.",
    "Mercedes told both drivers to stop racing each other early on; Antonelli later offered to hand the win to Russell, but the team said the gap had grown too big.",
    "Oscar Piastri held off Max Verstappen to take third for McLaren."
  ], "Formula1.com, Motorsport.com"],
  ["yas-marina|2026-12-04|f1|", [
    "Verstappen slipped to sixth during a troubled medium-tyre stint, then switched to softs and passed four rivals to retake the lead on the penultimate lap.",
    "He beat Oscar Piastri to the line by 1.672 seconds, after McLaren had told Piastri to retake the lead from teammate Lando Norris.",
    "Norris was given a five-second penalty for gaining an advantage by leaving the track while defending from George Russell, dropping him from fourth to fifth.",
    "The penalty cost McLaren third place in the constructors' championship to Red Bull, a call the team said it disagreed with."
  ], "Formula1.com"],
];
