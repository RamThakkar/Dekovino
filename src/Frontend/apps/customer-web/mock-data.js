window.dkData={
  categories:[
    {id:"laminates",name:"Laminates"},
    {id:"pvc-doors",name:"PVC Doors"},
    {id:"door-skins",name:"Door Skins"},
    {id:"wpc-doors",name:"WPC Doors"},
    {id:"door-frames",name:"Door Frames"},
    {id:"plywood-mdf-boards",name:"Plywood & MDF Boards"},
    {id:"decorative-veneers",name:"Decorative Veneers"},
    {id:"pvc-wpc-wall-panels",name:"PVC/WPC Wall Panels"},
    {id:"acrylic-sheets",name:"Acrylic Sheets"},
    {id:"edge-banding",name:"Edge Banding"}
  ],
  products:[
    {id:'607',categoryId:'laminates',name:'Warm woodgrain',group:'Woodgrains',image:'assets/materials/607.jpg',source:'607'},
    {id:'216',categoryId:'laminates',name:'Woven neutral',group:'Abstract & fabric',image:'assets/materials/216.jpg',source:'216'},
    {id:'104',categoryId:'laminates',name:'Pale neutral',group:'Solid colours',image:'assets/materials/104.jpg',source:'104'},
    {id:'b-506',categoryId:'laminates',name:'Blue mineral',group:'Stone & marble',image:'assets/materials/b-506.jpg',source:'B 506'}
  ],
  finishes:['Gloss (GL)','Matt (MT)','Suede (SF)'],
  banners:[
    {sequence:1,title:'Find the finish that makes the room.',body:'Explore four supplied laminate samples and imagine where they belong.',action:'Browse categories',href:'#categories',image:'assets/interior.jpg',expires:null},
    {sequence:2,title:'A closer look at every surface.',body:'Compare grain, colour and finish before you make a choice.',action:'Browse categories',href:'#categories',image:'assets/materials/607.jpg',expires:null},
    {sequence:3,title:'See your idea in a room.',body:'Try a conceptual preview with the supplied room photograph.',action:'Open visualizer',href:'#visualizer',image:'assets/interior.jpg',expires:null}
  ],
  brands:[
    {id:'bravia',name:'Bravia',status:'supplied',note:'Four confirmed product samples and one supplied Acrylic PDF.'},
    {id:'greenlam',name:'Greenlam',status:'reference',note:'Reference entry; no catalogue supplied.'},
    {id:'royale-touche',name:'Royale Touche',status:'reference',note:'Reference entry; no catalogue supplied.'},
    {id:'merino',name:'Merino',status:'reference',note:'Reference entry; no catalogue supplied.'},
    {id:'virgo',name:'Virgo',status:'reference',note:'Reference entry; no catalogue supplied.'},
    {id:'centuryply',name:'CenturyPly',status:'reference',note:'Reference entry; no catalogue supplied.'}
  ],
  catalogues:[
    {id:'bravia-acrylic',categoryId:'laminates',brandId:'bravia',brand:'Bravia',name:'Acrylic',file:'assets/catalogues/bravia-acrylic.pdf',cover:'assets/catalogues/bravia-acrylic-cover.jpg',productIds:[],download:true},
    {id:'greenply-pvc',categoryId:'wpc-doors',brandId:'greenply',brand:'Greenply',name:'PVC & WPC collection',file:'https://www.greenply.com/flipbook/examples/example-assets/books/pvc-catalogue.pdf',cover:'assets/catalogues/greenply-pvc-cover.jpg',productIds:[],external:true,pages:13},
    {id:'royale-acrylic',categoryId:'acrylic-sheets',brandId:'royale-touche',brand:'Royale Touche',name:'Acrylic collection',file:'https://royaletouche.com/acrylic/wp-content/uploads/2014/12/Acrylic-Digital-Catalogue-Royale-Touche-1.pdf',cover:'assets/catalogues/royale-acrylic-cover.jpg',productIds:[],external:true,pages:39},
    {id:'action-tesa-gallery',categoryId:'plywood-mdf-boards',brandId:'action-tesa',brand:'Action TESA',name:'Product gallery',file:'https://www.actiontesa.com/wp-content/uploads/2024/05/Product-Gallery.pdf',cover:'assets/catalogues/action-tesa-cover.jpg',productIds:[],external:true}
  ],
  catalogueCards:[{number:1,catalogueId:'bravia-acrylic',thumbnail:'assets/catalogues/bravia-acrylic-cover.jpg'}],
  room:'assets/interior.jpg',
  roomTypes:[
    {id:'living-room',name:'Living room',images:[{id:'supplied-living-room',name:'Sunlit living room',image:'assets/interior.jpg',surface:{name:'wall',x:.27,y:.23,w:.30,h:.35,clip:[[0,0],[1,.02],[1,1],[0,.92]]}}]},
    {id:'bedroom',name:'Bedroom',images:[{id:'bedroom-corner',name:'Calm bedroom corner',image:'assets/rooms/bedroom.jpg',surface:{name:'cabinet',x:.53,y:.60,w:.18,h:.20,clip:[[0,0],[1,.04],[1,1],[0,.91]]}}]},
    {id:'kitchen',name:'Kitchen',images:[{id:'bright-kitchen',name:'Bright shaker kitchen',image:'assets/rooms/kitchen.jpg',surface:{name:'cabinet',x:.28,y:.145,w:.095,h:.245,clip:[[0,0],[1,.02],[1,.99],[0,.97]]}}]},
    {id:'office',name:'Office',images:[{id:'meeting-room',name:'Modern meeting room',image:'assets/rooms/office.jpg',surface:{name:'wall',x:.65,y:.33,w:.065,h:.14,clip:[[0,0],[1,0],[1,1],[0,1]]}}]}
  ],
  // Approved brand/product eligibility is required before publishing an offer.
  promotions:[{id:'sample-greenlam-10',status:'sample',isSample:true,brandId:'greenlam',categoryId:'laminates',title:'10% off Greenlam laminates',description:'Sample offer for this preview. Explore the Greenlam range and try the product-discovery journey.',code:'SAMPLE10',appliesToWholeBrand:true,image:'assets/verified/greenlam-laminates.jpg',terms:'Preview only. Not a live Greenlam promotion; this code cannot be redeemed.'}],
  offerTypes:['Percentage discount','Fixed discount','Clearance','Buy one, get one','Free shipping','Bundle'],
  packages:[{id:'custom-preview',name:'Custom room preview',amount:'Price on request',validity:'To be confirmed'}],
  copy:{dataNote:'Sample data · Product brand, price and availability await confirmation.',preview:'Prototype · No real account, charge, dealer action or delivery is created.'}
};

// Compatibility for the existing home feature until it is migrated to the catalogue array.
window.dkData.catalogue=window.dkData.catalogues[0];

// Independently editable conceptual regions in each original room photograph.
for(const type of window.dkData.roomTypes){const room=type.images[0];room.surfaces=[{id:'main',...room.surface}];}
window.dkData.roomTypes.find(t=>t.id==='living-room').images[0].surfaces.push({id:'side-panel',name:'sideboard panel',x:.35,y:.55,w:.13,h:.08,clip:[[0,0],[1,0],[1,1],[0,1]]});
window.dkData.roomTypes.find(t=>t.id==='bedroom').images[0].surfaces.push({id:'drawer',name:'drawer front',x:.27,y:.55,w:.23,h:.09,clip:[[0,0],[1,.06],[1,1],[0,.92]]});
window.dkData.roomTypes.find(t=>t.id==='kitchen').images[0].surfaces.push({id:'right-cabinet',name:'right cabinet',x:.84,y:.68,w:.13,h:.24,clip:[[0,0],[1,.02],[1,1],[0,.89]]});
window.dkData.roomTypes.find(t=>t.id==='office').images[0].surfaces.push({id:'cabinet',name:'storage panel',x:.51,y:.49,w:.12,h:.045,clip:[[0,0],[1,0],[1,1],[0,1]]});
window.dkData.roomTypes.find(t=>t.id==='bedroom').images.unshift({id:'garden-bedroom',name:'Garden bedroom',image:'assets/rooms/bedroom-suite.jpg',surface:{name:'wall panel',x:.65,y:.23,w:.12,h:.20,clip:[[0,0],[1,0],[1,1],[0,1]]},surfaces:[{id:'main',name:'wall panel',x:.65,y:.23,w:.12,h:.20,clip:[[0,0],[1,0],[1,1],[0,1]]},{id:'bed-frame',name:'bed frame',x:.405,y:.765,w:.595,h:.15,clip:[[0,.35],[1,0],[1,.56],[0,1]]}]});
window.dkData.roomTypes.find(t=>t.id==='bedroom').images.push({id:'classic-bedroom',name:'Classic upholstered bedroom',image:'assets/rooms/bedroom-neutral.jpg',surface:{name:'left cabinet door',x:.008,y:.445,w:.075,h:.235,clip:[[0,.045],[1,0],[1,.95],[0,1]]},surfaces:[{id:'main',name:'left cabinet door',x:.008,y:.445,w:.075,h:.235,clip:[[0,.045],[1,0],[1,.95],[0,1]]},{id:'right-door',name:'right cabinet door',x:.089,y:.435,w:.08,h:.23,clip:[[0,.025],[1,0],[1,.93],[0,1]]}]});
window.dkData.roomTypes.find(t=>t.id==='living-room').images.push({id:'neutral-living-room',name:'Soft neutral living room',image:'assets/rooms/living-neutral.jpg',surface:{name:'wall panel',x:.475,y:.255,w:.095,h:.24,clip:[[0,0],[1,0],[1,1],[0,1]]},surfaces:[{id:'main',name:'wall panel',x:.475,y:.255,w:.095,h:.24,clip:[[0,0],[1,0],[1,1],[0,1]]}]});
