export async function loadJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url}: ${response.status}`);
  }
  try {
    return await response.json();
  } catch (error) {
    throw new Error(`${url} is not valid JSON`, { cause: error });
  }
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    throw new Error(`Could not load image ${url}`, { cause: error });
  }
  return image;
}
