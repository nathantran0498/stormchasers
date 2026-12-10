export function retainBodyComponent(data, width, height) {
  const labels = new Int32Array(width * height);
  const queue = new Int32Array(width * height);
  let label = 0, largest = 0, largestSize = 0;
  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (labels[pixel] || data[pixel * 4 + 3] < 20) continue;
    label++;
    let head = 0, tail = 1;
    queue[0] = pixel; labels[pixel] = label;
    while (head < tail) {
      const current = queue[head++];
      const x = current % width, y = Math.floor(current / width);
      for (let ny = Math.max(0,y-1); ny <= Math.min(height-1,y+1); ny++) {
        for (let nx = Math.max(0,x-1); nx <= Math.min(width-1,x+1); nx++) {
          const next = ny * width + nx;
          if (!labels[next] && data[next * 4 + 3] >= 20) {
            labels[next] = label; queue[tail++] = next;
          }
        }
      }
    }
    if (tail > largestSize) { largest = label; largestSize = tail; }
  }
  // The largest connected silhouette is the actor; disconnected edge fragments
  // belong to neighboring cells. Preserve soft antialiasing next to the body.
  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (labels[pixel] === largest) continue;
    const x = pixel % width, y = Math.floor(pixel / width);
    let adjacent = false;
    for (let ny = Math.max(0,y-1); ny <= Math.min(height-1,y+1); ny++) {
      for (let nx = Math.max(0,x-1); nx <= Math.min(width-1,x+1); nx++) {
        if (labels[ny * width + nx] === largest) adjacent = true;
      }
    }
    if (!adjacent) data[pixel * 4 + 3] = 0;
  }
}

