'use strict';
/* Load only the selected, unchanged PNGs supplied by the user. Native multi-tile
   objects are assembled bottom-right first, in their original 32 px coordinates. */
window.tibiaArtReady = (async () => {
  const revision = '16';
  const response = await fetch('data/tibia-art.json?v=' + revision);
  if (!response.ok) throw new Error('Tibia sprite manifest could not be loaded.');
  const manifest = await response.json();
  const images = new Map();
  const composed = new Map();
  const bookURLs = new Map();
  const extraImages = new Map();
  // A lossless atlas preserves every original pixel and needs just one request.
  const atlas = new Image();
  atlas.src = manifest.atlas.file + '?v=' + revision;
  await atlas.decode();
  manifest.atlas.ids.forEach((id, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    context.drawImage(atlas, (index % manifest.atlas.columns) * 32, Math.floor(index / manifest.atlas.columns) * 32, 32, 32, 0, 0, 32, 32);
    images.set(id, canvas);
  });

  await Promise.all(Object.entries(manifest.images || {}).map(async ([name, source]) => {
    const image = new Image();
    image.src = source.file + '?v=' + revision;
    await image.decode();
    extraImages.set(name, image);
  }));

  function layer(specification, layerIndex, direction, frame, patternX = 0, patternY = 0) {
    const [width, height, layers, patternsX, patternsY, patternsZ, frames] = specification.dimensions;
    const canvas = document.createElement('canvas');
    canvas.width = width * 32;
    canvas.height = height * 32;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    const px = direction === null ? patternX % patternsX : direction % patternsX;
    const py = patternY % patternsY;
    const offset = ((((frame % frames) * patternsZ) * patternsY + py) * patternsX + px) * layers * width * height;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const id = specification.sprites[offset + (layerIndex * height + y) * width + x];
        if (id && images.has(id)) context.drawImage(images.get(id), (width - 1 - x) * 32, (height - 1 - y) * 32);
      }
    }
    return canvas;
  }
  function item(name, frame = 0, patternX = 0, patternY = 0) {
    if (extraImages.has(name)) return extraImages.get(name);
    const specification = manifest.items[name];
    if (!specification) throw new Error('Unknown library sprite: ' + name);
    const frames = specification.dimensions[6];
    const key = [name, frame % frames, patternX, patternY].join(':');
    if (composed.has(key)) return composed.get(key);
    const canvas = layer(specification, 0, null, frame, patternX, patternY);
    const context = canvas.getContext('2d');
    for (let i = 1; i < specification.dimensions[2]; i++) context.drawImage(layer(specification, i, null, frame, patternX, patternY), 0, 0);
    composed.set(key, canvas);
    return canvas;
  }
  function outfit(name, facing, frame = 0) {
    const specification = manifest.outfits[name];
    const direction = { north: 0, east: 1, south: 2, west: 3 }[facing] ?? 2;
    const key = [name, direction, frame % specification.dimensions[6]].join(':');
    if (composed.has(key)) return composed.get(key);
    const canvas = layer(specification, 0, direction, frame);
    if (specification.colours && specification.dimensions[2] > 1) {
      // Tibia's original yellow/red/green/blue outfit mask defines dye regions.
      // Dye multiplies the native shading; PNG source files are never rewritten.
      const context = canvas.getContext('2d');
      const data = context.getImageData(0, 0, canvas.width, canvas.height);
      // The supplied walking frames have a neutral shirt, while the standing
      // pose already has a red shirt. Match its brightest dyed red swatch so
      // starting to walk does not change the traveller's clothes.
      let walkingBody=null;
      if(frame%specification.dimensions[6]!==0){
        const standing=layer(specification,0,direction,0).getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        const standingMask=layer(specification,1,direction,0).getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        let brightest=-1;
        for(let i=0;i<standing.length;i+=4){
          if(!standingMask[i+3]||standingMask[i]<=127||standingMask[i+1]>127)continue;
          const brightness=Math.max(standing[i],standing[i+1],standing[i+2]);
          if(brightness>brightest){brightest=brightness;walkingBody=specification.colours.body.map((dye,c)=>standing[i+c]*dye/255);}
        }
        // Some standing sprites have the red coat baked into the source and no
        // red dye region at all. Preserve that original coat colour as well.
        if(!walkingBody){
          for(let i=0;i<standing.length;i+=4){
            if(!standing[i+3]||standing[i]<=standing[i+1]*1.5||standing[i]<=standing[i+2]*1.5)continue;
            const redness=standing[i]-Math.max(standing[i+1],standing[i+2]);
            if(redness>brightest){brightest=redness;walkingBody=[standing[i],standing[i+1],standing[i+2]];}
          }
        }
      }
      const mask = layer(specification, 1, direction, frame).getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.data.length; i += 4) {
        if (!mask[i + 3]) continue;
        const part = mask[i] > 127 && mask[i + 1] > 127 ? 'head' : mask[i] > 127 ? 'body' : mask[i + 1] > 127 ? 'legs' : 'feet';
        const colour = specification.colours[part];
        const brightness=Math.max(data.data[i],data.data[i+1],data.data[i+2]);
        for (let channel = 0; channel < 3; channel++) data.data[i + channel] = Math.round(part==='body'&&walkingBody ? brightness*walkingBody[channel]/255 : data.data[i + channel] * colour[channel] / 255);
      }
      context.putImageData(data, 0, 0);
    }
    composed.set(key, canvas);
    return canvas;
  }
  const art = Object.freeze({
    item, outfit,
    bookURL(seed) {
      const id = manifest.books[((seed % manifest.books.length) + manifest.books.length) % manifest.books.length];
      if (!bookURLs.has(id)) bookURLs.set(id, images.get(id).toDataURL('image/png'));
      return bookURLs.get(id);
    },
    get fileCount() { return images.size; }
  });
  window.TibiaArt = art;
  document.dispatchEvent(new Event('tibia:ready'));
  return art;
})();
// Leave a rejected promise for the scene's error handler; avoid an unhandled rejection.
window.tibiaArtReady.catch(() => {});
