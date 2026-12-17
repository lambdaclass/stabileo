import java.io.*;
import java.util.Locale;
public class Driver {
  public static void main(String[] args) throws Exception {
    long seed = Long.parseLong(args[0]);
    String out = args[1];
    int maxDraws = Integer.parseInt(args[2]);
    QuadrilateralMinimalSurface s = new QuadrilateralMinimalSurface();
    s.outDir = out;
    s.randomSeed(seed);
    s.setup();
    double[][][] prev = copy(s.x);
    int draws = 0;
    double change = Double.NaN;
    long t0 = System.nanoTime();
    while (draws < maxDraws) {
      s.draw();
      draws++;
      if (draws % 50 == 0) {
        change = 0;
        for (int i = 0; i <= s.n; i++) for (int j = 0; j <= s.n; j++) if (s.active[i][j]) for (int k = 0; k < 3; k++) change = Math.max(change, Math.abs(s.x[i][j][k] - prev[i][j][k]));
        prev = copy(s.x);
        if (draws % 5000 == 0) System.err.printf(Locale.ROOT, "draws %d  max change over 50 draws %.3e%n", draws, change);
        if (change < 1e-11) break;
      }
    }
    double seconds = (System.nanoTime() - t0) * 1e-9;
    if (!(change < 1e-11)) {
      System.err.printf(Locale.ROOT, "not converged after %d draws (max change over 50 draws %.3e); no output written%n", draws, change);
      System.exit(1);
    }
    s.keyPressed = true; s.keyCode = PStub.RIGHT;
    s.draw();
    try (PrintWriter w = new PrintWriter(new FileWriter(new File(out, "processing_nodes.json")))) {
      w.printf(Locale.ROOT, "{\"seed\":%d,\"draws\":%d,\"iterations\":%d,\"final_change_per_50_draws\":%.17g,\"seconds\":%.3f,\"n\":%d,\"nodes\":[", seed, draws, draws * 20, change, seconds, s.n);
      boolean first = true;
      for (int i = 0; i <= s.n; i++) for (int j = 0; j <= s.n; j++) if (s.active[i][j]) {
        w.printf(Locale.ROOT, "%s[%d,%d,%d,%.17g,%.17g,%.17g]", first ? "" : ",", i, j, s.cableNode[i][j] ? 1 : 0, s.x[i][j][0], s.x[i][j][1], s.x[i][j][2]);
        first = false;
      }
      w.print("]}\n");
    }
    System.err.printf(Locale.ROOT, "done: %d draws, %.1f s, exited=%b%n", draws, seconds, s.exited);
  }
  static double[][][] copy(double[][][] a) { double[][][] b = new double[a.length][][]; for (int i = 0; i < a.length; i++) { b[i] = new double[a[i].length][]; for (int j = 0; j < a[i].length; j++) b[i][j] = a[i][j].clone(); } return b; }
}
