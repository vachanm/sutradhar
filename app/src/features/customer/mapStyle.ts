/** Warm "paper map" Google Maps style matching the design tokens. */
export const MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#efe4d3' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#5a4a3f' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f7f0e6' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#fffaf2' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#ead6b4' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9dcd8' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#e6dcc6' }] },
  {
    featureType: 'administrative',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#d8c7b0' }],
  },
];
