# Who Recognizes Kosovo?

An interactive 3D globe visualization showing which countries recognize Kosovo as an independent state.

**Live demo:** [whorecognizeskosovo.org](https://whorecognizeskosovo.org)

![Preview](preview.png)

## Features

- Interactive 3D globe with country recognition data
- Timeline showing recognition history from 2008 to present
- Search functionality to find specific countries
- Detailed country information including recognition date and diplomatic sources
- Mobile-responsive design
- Accessibility support

## Tech Stack

- Vanilla JavaScript
- [D3.js](https://d3js.org/) (v7) for globe visualization
- [TopoJSON](https://github.com/topojson/topojson) for map data
- CSS with animations

## Development

### Running Locally

Simply open `index.html` in a browser, or use any local server:

```bash
# Using Python
python3 -m http.server 8000

# Using Node
npx serve
```

### Building for Production

Requires Node.js for minification:

```bash
npm install
npm run build
```

This minifies JS and CSS for deployment.

## Data Sources

- Recognition data compiled from official diplomatic sources and the [Kosovo Ministry of Foreign Affairs](https://www.mfa-ks.net/)
- Country boundaries from [Natural Earth](https://www.naturalearthdata.com/)
- Flag images from [Flagpedia](https://flagpedia.net/) (Public Domain)

## Contributing

Contributions are welcome! If you find outdated recognition data or want to improve the visualization:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

For data updates, please include a reliable source.

## License

[MIT](LICENSE)
