import type {StyleSpecification} from 'maplibre-gl';

export type MapTheme = 'light' | 'dark';

// The map and route planner use the same FoodMap-hosted OSM extract.
export function campusStyle(theme:MapTheme):StyleSpecification {
 const dark=theme==='dark';
 return {
  version:8,
  sources:{
   streets:{
    type:'geojson',
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    data:{type:'FeatureCollection',features:[]},
   }
  },
  layers:[
   {id:'background',type:'background',paint:{'background-color':dark?'#172630':'#e9eee9'}},
   {id:'road-edge',source:'streets',type:'line',paint:{'line-color':dark?'#273e49':'#c9d4d2','line-width':['interpolate',['linear'],['zoom'],13,1,16,5,18,13]}},
   {id:'road',source:'streets',type:'line',paint:{'line-color':dark?'#49616d':'#ffffff','line-width':['interpolate',['linear'],['zoom'],13,0.4,16,3,18,10]}}
  ]
 };
}
