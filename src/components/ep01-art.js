// Tie illustrations to stable event IDs; changing pages or loading restores the same shot.
const plates = {
  'ep01-s01-e017':'stone', 'ep01-s01-e018':'stone',
  'ep01-s05-e016':'stone', 'ep01-s06-e087':'craft',
  'ep01-s07-e054':'sea', 'ep01-s07-e055':'sea',
  'ep01-s02-e041':'trial', 'ep01-s02-e042':'trial', 'ep01-s02-e043':'trial',
  'ep01-s07-e069':'fish', 'ep01-s07-e070':'fish',
  'ep01-s07-e081':'sea',
  'ep01-s08-e010':'shell', 'ep01-s08-e011':'shell', 'ep01-s08-e012':'shell',
  'epilogue_seaside_c-e006':'shell', 'epilogue_seaside_b-e005':'shell',
  'epilogue_workshop_a-e002':'craft',
  'epilogue_seaside_b-e003':'sea', 'epilogue_seaside_c-e005':'sea',
  'epilogue_pause_d-e001':'stone', 'epilogue_pause_d-e002':'pause'
};

export function composeShot(media, eventId, background) {
  const plate = plates[eventId];
  media.classList.toggle('ep01-plate', Boolean(plate));
  if (plate) return 'ep01_' + plate;
  if (eventId.startsWith('epilogue_workshop_a-') && background === 'bg_vehicle_course') return 'ep01_workshop';
  if (eventId.startsWith('ep01-') && background === 'bg_workshop') return 'ep01_workshop';
  return background;
}
