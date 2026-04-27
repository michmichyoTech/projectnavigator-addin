// Return the accepted planning-file formats for the file picker.
// Input: none.
// Output: string containing the HTML accept attribute value.
export function getPlanningFileAcceptValue() {
  return ".json,.csv,.xml,.mpp,application/json,text/csv,application/xml,text/xml";
}

// Return the first selected file from a FileList-like object.
// Input: fileList object from an input[type=file].
// Output: File object or null when nothing is selected.
export function getSelectedFile(fileList) {
  if (!fileList || fileList.length === 0) {
    return null;
  }

  return fileList[0];
}
