'use strict';
/* Load only the selected, unchanged PNGs supplied by the user. Native multi-tile
   objects are assembled bottom-right first, in their original 32 px coordinates. */
window.tibiaArtReady = (async () => {
  const revision = 'outfits-20261229';
  // A local preview can reset a connection during its initial burst of images.
  // Retry network failures without changing or replacing the supplied artwork.
  async function loadImage(image,source){
    for(let attempt=0;attempt<3;attempt++){
      try{
        image.src=source+(attempt?'&retry='+attempt:'');
        await image.decode();return;
      }catch(error){
        if(attempt===2)throw error;
        await new Promise(resolve=>setTimeout(resolve,150*(attempt+1)));
      }
    }
  }
  let response;
  for(let attempt=0;attempt<3;attempt++){
    try{response=await fetch('data/tibia-art.json?v='+revision);break;}
    catch(error){if(attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,150*(attempt+1)));}
  }
  if (!response.ok) throw new Error('Tibia sprite manifest could not be loaded.');
  const manifest = await response.json();
  const images = new Map();
  const composed = new Map();
  const bookURLs = new Map();
  const extraImages = new Map();
  // A lossless atlas preserves every original pixel and needs just one request.
  const atlas = new Image();
  await loadImage(atlas,manifest.atlas.file+'?v='+revision);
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
    await loadImage(image,source.file+'?v='+revision);
    extraImages.set(name, image);
  }));

  function layer(specification, layerIndex, direction, frame, patternX = 0, patternY = 0) {
    const [width, height, layers, patternsX, patternsY, patternsZ, frames] = specification.dimensions;
    const canvas = document.createElement('canvas');
    canvas.width = width * 32;
    canvas.height = height * 32;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    const px = direction === null ? (patternX % patternsX + patternsX) % patternsX : direction % patternsX;
    const py = (patternY % patternsY + patternsY) % patternsY;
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
  function animationFrame(name,facing,elapsed){
    const animation=manifest.animations?.[name];if(!animation)return 0;
    const frames=animation.frames[facing]||animation.frames.south;
    // Start with the alternate walking pose; pose zero is the resting pose.
    return (1+Math.floor(Math.max(0,elapsed)/animation.frameDurationMs))%frames.length;
  }
  function outfit(name, facing, frame = 0) {
    const animation=manifest.animations?.[name];
    if(animation){
      const frames=animation.frames[facing]||animation.frames.south;
      return extraImages.get(frames[((frame%frames.length)+frames.length)%frames.length]);
    }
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
      const mask = layer(specification, 1, direction, frame).getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.data.length; i += 4) {
        if (!mask[i + 3]) continue;
        const part = mask[i] > 127 && mask[i + 1] > 127 ? 'head' : mask[i] > 127 ? 'body' : mask[i + 1] > 127 ? 'legs' : 'feet';
        const colour = specification.colours[part];
        for (let channel = 0; channel < 3; channel++) data.data[i + channel] = Math.round(data.data[i + channel] * colour[channel] / 255);
      }
      context.putImageData(data, 0, 0);
    }
    composed.set(key, canvas);
    return canvas;
  }
  const art = Object.freeze({
    item, outfit, animationFrame,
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
