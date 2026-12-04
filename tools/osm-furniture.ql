[out:json][timeout:180];
(
  nwr["amenity"~"^(bench|waste_basket|drinking_water|bicycle_parking|bicycle_rental|vending_machine|fountain|shelter|picnic_table|clock|toilets|charging_station|post_box|parcel_locker|recycling|waste_disposal|bbq)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["highway"~"^(street_lamp|bus_stop|traffic_signals)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["public_transport"="platform"](45.00036,39.02185,45.02815,39.06089);
  nwr["shop"~"^(kiosk|convenience|bakery|butcher)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["tourism"~"^(artwork|information|attraction)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["leisure"~"^(playground|picnic_table|fitness_station)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["man_made"~"^(street_cabinet|water_tap|clock|surveillance|flagpole|water_well)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["barrier"~"^(gate|bollard|lift_gate)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["emergency"~"^(fire_hydrant|defibrillator)$"](45.00036,39.02185,45.02815,39.06089);
  nwr["historic"](45.00036,39.02185,45.02815,39.06089);
  nwr["advertising"](45.00036,39.02185,45.02815,39.06089);
);
out center tags;
