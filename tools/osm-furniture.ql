[out:json][timeout:180];
(
  nwr["amenity"~"^(bench|waste_basket|drinking_water|bicycle_parking|vending_machine|fountain|shelter|picnic_table|clock)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["highway"="street_lamp"](45.00036,39.02185,45.02815,39.06089);
  nwr["shop"~"^(kiosk|convenience|bakery|butcher)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["tourism"~"^(artwork|information|attraction)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["leisure"~"^(playground|picnic_table|fitness_station)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["man_made"~"^(street_cabinet|water_tap|clock|surveillance)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["historic"](45.00036,39.02185,45.02815,39.06089);
  nwr["advertising"](45.00036,39.02185,45.02815,39.06089);
);
out center tags;
