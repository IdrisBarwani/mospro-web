// Restore the asset sets from the previous successful deployment, including on
// fresh build workers. HTML and estimate data always come from the current build.
export async function onPreBuild({ utils }) {
  await utils.cache.restore('.mospro-release');
}
export async function onSuccess({ utils }) {
  await utils.cache.save('.mospro-release');
}
