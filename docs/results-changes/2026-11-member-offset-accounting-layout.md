# Verify the requested member load arm

Spatial load accounting now checks the moment at the requested member position. If an expansion omits a load arm, the missing moment blocks analysis. An input builder explicitly using the original nodes checks the load on the original member line.

The integration branch previously inferred the requested position from the assembled member endpoints. With normal expansion, the tested model gives the same answer. The original-node option previously refused valid member loads in independent case checks.
