// random(float), random(float, float) and randomSeed(long) follow Processing's PApplet
// (processing/processing4, core, LGPL 2.1; (c) The Processing Foundation, Ben Fry and Casey Reas, Massachusetts Institute of Technology)
// so a seeded run draws the sketch's start exactly as the Processing runtime does.
import java.io.*;
import java.util.Random;
public abstract class PStub {
  public int width = 1920, height = 1080;
  public boolean keyPressed = false;
  public int keyCode = 0;
  public static final int RIGHT = 39;
  public boolean exited = false;
  public String outDir = ".";
  Random internalRandom;
  public final float random(float high) {
    if (high == 0 || high != high) return 0;
    if (internalRandom == null) internalRandom = new Random();
    float value;
    do { value = internalRandom.nextFloat() * high; } while (value == high);
    return value;
  }
  public final float random(float low, float high) {
    if (low >= high) return low;
    float diff = high - low;
    float value;
    do { value = random(diff) + low; } while (value == high);
    return value;
  }
  public final void randomSeed(long seed) { if (internalRandom == null) internalRandom = new Random(); internalRandom.setSeed(seed); }
  public void size(int w, int h) {}
  public void fullScreen() {}
  public void smooth(int s) {}
  public void background(int c) {}
  public void translate(float x, float y) {}
  public void translate(int x, int y) {}
  public void noFill() {}
  public void fill(int r, int g, int b) {}
  public void fill(int c) {}
  public void stroke(int c) {}
  public void stroke(int r, int g, int b) {}
  public void strokeWeight(float w) {}
  public int color(int r, int g, int b, int a) { return (a << 24) | (r << 16) | (g << 8) | b; }
  public void beginShape() {}
  public void endShape() {}
  public void vertex(float x, float y) {}
  public void circle(float x, float y, float d) {}
  public void line(float a, float b, float c, float d) {}
  public void saveFrame(String name) {}
  public void exit() { exited = true; }
  public void println(String s) { System.out.println(s); }
  public PrintWriter createWriter(String name) {
    try { return new PrintWriter(new FileWriter(new File(outDir, name))); } catch (IOException e) { throw new UncheckedIOException(e); }
  }
}
