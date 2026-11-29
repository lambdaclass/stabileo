### Fixed
#### Large IFC files retain their setting-out grid

The optional sheet exporter can append an IFC grid when the file has hundreds of thousands of entities. It assigns grid identifiers above the largest existing identifier regardless of file order.
