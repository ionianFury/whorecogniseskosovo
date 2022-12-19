let dataset;

fetch('data.json')
  .then(response => response.json())
  .then(data => {
    console.log("Data sucessfully loaded: ", data)
    dataset = data;
  })
  .catch(error => {
    console.error(error);
});