# Eurocode snow on roofs carried by shells

The EN and UK automatic roof generators previously allowed a mixed roof to receive snow only on its member carriers. A roof carried entirely by shells could be left unloaded. This also affects earthquake combinations that include snow in storey weight.

Automatic generation now blocks when gravity ownership identifies an exposed shell roof. Specify snow loads and their seismic mass consistently for these roofs. A region explicitly selecting individual members still applies snow only to the selected members. The saved model does not retain the original automatic region, so review any exposed shell roof with a recorded Eurocode snow basis or enabled snow configuration.
