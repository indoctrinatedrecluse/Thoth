using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Microsoft.Win32;

[assembly: AssemblyTitle("Thoth IDE Setup")]
[assembly: AssemblyProduct("Thoth IDE")]
[assembly: AssemblyCompany("Abhishek Mitra (indoctrinatedrecluse)")]
[assembly: AssemblyVersion("0.2.2.0")]
[assembly: AssemblyFileVersion("0.2.2.0")]

namespace ThothSetup
{
    public class SetupApp : Application
    {
        private const string ProductName = "Thoth IDE";
        private const string ProductVersion = "0.2.2";
        private const string Publisher = "Abhishek Mitra (indoctrinatedrecluse)";
        private const string Website = "https://github.com/indoctrinatedrecluse/Thoth";
        private const string UninstallRegKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\ThothIDE";
        private const string AppExeName = "Thoth IDE.exe";

        private static readonly string[] Romans = { "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X" };

        [STAThread]
        public static void Main(string[] args)
        {
            var app = new SetupApp();
            bool isUninstall = false;
            bool isAutoUpdate = false;
            string assetsDir = AppDomain.CurrentDomain.BaseDirectory;

            foreach (var arg in args)
            {
                if (arg.Equals("/uninstall", StringComparison.OrdinalIgnoreCase)) isUninstall = true;
                else if (arg.Equals("/update", StringComparison.OrdinalIgnoreCase) || arg.Equals("/S", StringComparison.OrdinalIgnoreCase)) isAutoUpdate = true;
                else if (Directory.Exists(arg)) assetsDir = arg;
            }

            if (isUninstall)
            {
                app.Run(CreateUninstallWindow());
            }
            else
            {
                app.Run(CreateInstallWindow(assetsDir, isAutoUpdate));
            }
        }

        private static Color HexColor(string hex)
        {
            return (Color)ColorConverter.ConvertFromString(hex);
        }

        private static SolidColorBrush HexBrush(string hex)
        {
            var b = new SolidColorBrush(HexColor(hex));
            b.Freeze();
            return b;
        }

        private static Window CreateBaseWindow(string title, string iconPath)
        {
            var win = new Window
            {
                Title = title,
                Width = 840,
                Height = 540,
                WindowStartupLocation = WindowStartupLocation.CenterScreen,
                WindowStyle = WindowStyle.None,
                AllowsTransparency = true,
                Background = Brushes.Transparent,
                ResizeMode = ResizeMode.NoResize
            };

            if (!string.IsNullOrEmpty(iconPath) && File.Exists(iconPath))
            {
                try
                {
                    win.Icon = BitmapFrame.Create(new Uri(iconPath, UriKind.Absolute));
                }
                catch { }
            }
            return win;
        }

        private static Window CreateInstallWindow(string assetsDir, bool isAutoUpdate)
        {
            string iconPath = System.IO.Path.Combine(assetsDir, "thoth-icon.ico");
            string videoPath = System.IO.Path.Combine(assetsDir, "thoth-installer-bg.mp4");
            string stillPath = System.IO.Path.Combine(assetsDir, "thoth-installer-bg.png");
            string licensePath = System.IO.Path.Combine(assetsDir, "LICENSE");
            string payloadZip = System.IO.Path.Combine(assetsDir, "ThothIDE-payload.zip");

            var win = CreateBaseWindow("Thoth IDE Setup", iconPath);

            var rootBorder = new Border
            {
                CornerRadius = new CornerRadius(14),
                BorderBrush = HexBrush("#D4AF37"),
                BorderThickness = new Thickness(1.5),
                Background = HexBrush("#0B0D14"),
                ClipToBounds = true
            };

            var rootGrid = new Grid();
            rootBorder.Child = rootGrid;
            win.Content = rootGrid == null ? null : rootBorder;

            // Background layer: Still image + looping muted MP4 video
            if (File.Exists(stillPath))
            {
                try
                {
                    var bgImg = new Image
                    {
                        Source = new BitmapImage(new Uri(stillPath, UriKind.Absolute)),
                        Stretch = Stretch.UniformToFill,
                        Opacity = 0.55
                    };
                    rootGrid.Children.Add(bgImg);
                }
                catch { }
            }

            MediaElement bgVideo = null;
            bool videoEnabled = File.Exists(videoPath);
            if (videoEnabled)
            {
                bgVideo = new MediaElement
                {
                    Source = new Uri(videoPath, UriKind.Absolute),
                    LoadedBehavior = MediaState.Manual,
                    UnloadedBehavior = MediaState.Manual,
                    Volume = 0,
                    IsMuted = true,
                    Stretch = Stretch.UniformToFill,
                    Opacity = 0.62
                };
                bgVideo.MediaEnded += (s, e) =>
                {
                    bgVideo.Position = TimeSpan.Zero;
                    bgVideo.Play();
                };
                bgVideo.Loaded += (s, e) => bgVideo.Play();
                rootGrid.Children.Add(bgVideo);
            }

            // Obsidian gradient scrim for crisp contrast
            var scrim = new Border
            {
                Background = new LinearGradientBrush(
                    HexColor("#D9080A10"),
                    HexColor("#E80B0D14"),
                    90)
            };
            rootGrid.Children.Add(scrim);

            // Foreground layout
            var mainStack = new Grid { Margin = new Thickness(28, 20, 28, 22) };
            mainStack.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); // Titlebar
            mainStack.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) }); // Body
            mainStack.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto }); // Footer
            rootGrid.Children.Add(mainStack);

            // Top Titlebar (draggable)
            var titleBar = new DockPanel { LastChildFill = false, Background = Brushes.Transparent };
            titleBar.MouseLeftButtonDown += (s, e) => { if (e.ButtonState == MouseButtonState.Pressed) win.DragMove(); };

            var brandPanel = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            if (File.Exists(iconPath))
            {
                try
                {
                    brandPanel.Children.Add(new Image
                    {
                        Source = BitmapFrame.Create(new Uri(iconPath, UriKind.Absolute)),
                        Width = 34,
                        Height = 34,
                        Margin = new Thickness(0, 0, 12, 0)
                    });
                }
                catch { }
            }
            var titleStack = new StackPanel();
            titleStack.Children.Add(new TextBlock
            {
                Text = "THOTH IDE  •  INSTALLER",
                FontSize = 18,
                FontWeight = FontWeights.Bold,
                Foreground = HexBrush("#F5D061")
            });
            titleStack.Children.Add(new TextBlock
            {
                Text = "v" + ProductVersion + "  •  By " + Publisher,
                FontSize = 11,
                Foreground = HexBrush("#B8AD90")
            });
            brandPanel.Children.Add(titleStack);
            DockPanel.SetDock(brandPanel, Dock.Left);
            titleBar.Children.Add(brandPanel);

            var controlsPanel = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            if (videoEnabled)
            {
                var bgToggle = MakeSecondaryButton("Bg: Moving");
                bgToggle.Margin = new Thickness(0, 0, 8, 0);
                bgToggle.Click += (s, e) =>
                {
                    if (bgVideo.Visibility == Visibility.Visible)
                    {
                        bgVideo.Pause();
                        bgVideo.Visibility = Visibility.Collapsed;
                        bgToggle.Content = "Bg: Still";
                    }
                    else
                    {
                        bgVideo.Visibility = Visibility.Visible;
                        bgVideo.Play();
                        bgToggle.Content = "Bg: Moving";
                    }
                };
                controlsPanel.Children.Add(bgToggle);
            }

            var minBtn = MakeSecondaryButton("—");
            minBtn.Width = 30;
            minBtn.Margin = new Thickness(0, 0, 6, 0);
            minBtn.Click += (s, e) => win.WindowState = WindowState.Minimized;
            controlsPanel.Children.Add(minBtn);

            var closeBtn = MakeSecondaryButton("✕");
            closeBtn.Width = 30;
            closeBtn.Click += (s, e) => win.Close();
            controlsPanel.Children.Add(closeBtn);

            DockPanel.SetDock(controlsPanel, Dock.Right);
            titleBar.Children.Add(controlsPanel);
            Grid.SetRow(titleBar, 0);
            mainStack.Children.Add(titleBar);

            // Body
            var bodyPanel = new StackPanel { Margin = new Thickness(0, 18, 0, 14) };
            Grid.SetRow(bodyPanel, 1);
            mainStack.Children.Add(bodyPanel);

            bodyPanel.Children.Add(new TextBlock
            {
                Text = "Install Directory",
                FontSize = 12,
                FontWeight = FontWeights.SemiBold,
                Foreground = HexBrush("#D4AF37"),
                Margin = new Thickness(0, 0, 0, 6)
            });

            string defaultDir = System.IO.Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs", "ThothIDE");
            try
            {
                using (var existingKey = Registry.CurrentUser.OpenSubKey(@"Software\ThothIDE"))
                {
                    var savedDir = existingKey != null ? existingKey.GetValue("InstallDir") as string : null;
                    if (!string.IsNullOrWhiteSpace(savedDir))
                        defaultDir = savedDir;
                }
            }
            catch { }

            var dirGrid = new Grid { Margin = new Thickness(0, 0, 0, 14) };
            dirGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            dirGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            var dirBox = new TextBox
            {
                Text = defaultDir,
                Height = 32,
                Padding = new Thickness(10, 6, 10, 6),
                Background = HexBrush("#141926"),
                Foreground = HexBrush("#F4EBD0"),
                BorderBrush = HexBrush("#8A7224"),
                BorderThickness = new Thickness(1),
                FontSize = 12.5,
                VerticalContentAlignment = VerticalAlignment.Center
            };
            Grid.SetColumn(dirBox, 0);
            dirGrid.Children.Add(dirBox);

            var browseBtn = MakeSecondaryButton("Browse...");
            browseBtn.Margin = new Thickness(8, 0, 0, 0);
            browseBtn.Height = 32;
            browseBtn.Click += (s, e) =>
            {
                using (var dlg = new System.Windows.Forms.FolderBrowserDialog())
                {
                    dlg.Description = "Choose Thoth IDE installation directory";
                    dlg.SelectedPath = dirBox.Text;
                    if (dlg.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                    {
                        dirBox.Text = System.IO.Path.Combine(dlg.SelectedPath, "ThothIDE");
                    }
                }
            };
            Grid.SetColumn(browseBtn, 1);
            dirGrid.Children.Add(browseBtn);
            bodyPanel.Children.Add(dirGrid);

            // Options
            var optBorder = new Border
            {
                Background = HexBrush("#88111624"),
                BorderBrush = HexBrush("#55D4AF37"),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(14, 12, 14, 12),
                Margin = new Thickness(0, 0, 0, 14)
            };
            var optGrid = new Grid();
            optGrid.ColumnDefinitions.Add(new ColumnDefinition());
            optGrid.ColumnDefinitions.Add(new ColumnDefinition());
            optGrid.RowDefinitions.Add(new RowDefinition());
            optGrid.RowDefinitions.Add(new RowDefinition());

            var chkDesktop = MakeCheckBox("Create Desktop Shortcut", true);
            var chkStartMenu = MakeCheckBox("Create Start Menu Shortcut", true);
            var chkTaskbar = MakeCheckBox("Pin to Taskbar", false);
            var chkLaunch = MakeCheckBox("Launch Thoth IDE after install", true);

            Grid.SetRow(chkDesktop, 0); Grid.SetColumn(chkDesktop, 0);
            Grid.SetRow(chkStartMenu, 0); Grid.SetColumn(chkStartMenu, 1);
            Grid.SetRow(chkTaskbar, 1); Grid.SetColumn(chkTaskbar, 0);
            Grid.SetRow(chkLaunch, 1); Grid.SetColumn(chkLaunch, 1);
            chkTaskbar.Margin = new Thickness(0, 8, 0, 0);
            chkLaunch.Margin = new Thickness(0, 8, 0, 0);

            optGrid.Children.Add(chkDesktop);
            optGrid.Children.Add(chkStartMenu);
            optGrid.Children.Add(chkTaskbar);
            optGrid.Children.Add(chkLaunch);
            optBorder.Child = optGrid;
            bodyPanel.Children.Add(optBorder);

            // License toggle + box
            var licenseText = File.Exists(licensePath)
                ? File.ReadAllText(licensePath)
                : "Copyright (c) 2026 Abhishek Mitra (indoctrinatedrecluse). All Rights Reserved.";

            var licenseToggle = MakeSecondaryButton("▶ View License Agreement");
            licenseToggle.HorizontalAlignment = HorizontalAlignment.Left;
            licenseToggle.Margin = new Thickness(0, 0, 0, 6);
            bodyPanel.Children.Add(licenseToggle);

            var licenseBox = new TextBox
            {
                Text = licenseText,
                IsReadOnly = true,
                TextWrapping = TextWrapping.Wrap,
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                Height = 80,
                Visibility = Visibility.Collapsed,
                Background = HexBrush("#CC0E121D"),
                Foreground = HexBrush("#D8CEB4"),
                BorderBrush = HexBrush("#44D4AF37"),
                Padding = new Thickness(8),
                FontSize = 11,
                Margin = new Thickness(0, 0, 0, 10)
            };
            licenseToggle.Click += (s, e) =>
            {
                bool show = licenseBox.Visibility != Visibility.Visible;
                licenseBox.Visibility = show ? Visibility.Visible : Visibility.Collapsed;
                licenseToggle.Content = show ? "▼ Hide License Agreement" : "▶ View License Agreement";
            };
            bodyPanel.Children.Add(licenseBox);

            // Roman Numeral Progress Row
            var romanPanel = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Center,
                Margin = new Thickness(0, 6, 0, 8)
            };
            var romanBlocks = new TextBlock[10];
            for (int i = 0; i < 10; i++)
            {
                romanBlocks[i] = new TextBlock
                {
                    Text = Romans[i],
                    FontSize = 13,
                    FontWeight = FontWeights.Bold,
                    Foreground = HexBrush("#4A4638"),
                    Margin = new Thickness(8, 0, 8, 0)
                };
                romanPanel.Children.Add(romanBlocks[i]);
            }
            bodyPanel.Children.Add(romanPanel);

            var progressBar = new ProgressBar
            {
                Minimum = 0,
                Maximum = 100,
                Value = 0,
                Height = 10,
                Background = HexBrush("#1A2030"),
                Foreground = HexBrush("#D4AF37"),
                BorderBrush = HexBrush("#66D4AF37"),
                BorderThickness = new Thickness(1)
            };
            bodyPanel.Children.Add(progressBar);

            var statusText = new TextBlock
            {
                Text = "Ready to install Thoth IDE.",
                FontSize = 12,
                Foreground = HexBrush("#B8AD90"),
                Margin = new Thickness(0, 8, 0, 0),
                HorizontalAlignment = HorizontalAlignment.Center
            };
            bodyPanel.Children.Add(statusText);

            // Footer
            var footer = new DockPanel { LastChildFill = false };
            Grid.SetRow(footer, 2);
            mainStack.Children.Add(footer);

            var cancelBtn = MakeSecondaryButton("Cancel");
            cancelBtn.Width = 100;
            cancelBtn.Height = 36;
            cancelBtn.Click += (s, e) => win.Close();
            DockPanel.SetDock(cancelBtn, Dock.Left);
            footer.Children.Add(cancelBtn);

            var installBtn = new Button
            {
                Content = "Install Thoth IDE",
                Width = 170,
                Height = 36,
                FontSize = 13,
                FontWeight = FontWeights.Bold,
                Background = HexBrush("#D4AF37"),
                Foreground = HexBrush("#0B0D14"),
                BorderThickness = new Thickness(0),
                Cursor = Cursors.Hand
            };
            DockPanel.SetDock(installBtn, Dock.Right);
            footer.Children.Add(installBtn);

            installBtn.Click += async (s, e) =>
            {
                string targetDir = dirBox.Text.Trim();
                if (string.IsNullOrEmpty(targetDir))
                {
                    MessageBox.Show(win, "Please choose an install directory.", ProductName, MessageBoxButton.OK, MessageBoxImage.Warning);
                    return;
                }
                if (!File.Exists(payloadZip))
                {
                    MessageBox.Show(win, "Installer payload not found: " + payloadZip, ProductName, MessageBoxButton.OK, MessageBoxImage.Error);
                    return;
                }

                installBtn.IsEnabled = false;
                browseBtn.IsEnabled = false;
                dirBox.IsEnabled = false;
                cancelBtn.IsEnabled = false;

                bool createDesktop = chkDesktop.IsChecked == true;
                bool createStart = chkStartMenu.IsChecked == true;
                bool pinTaskbar = chkTaskbar.IsChecked == true;
                bool launchAfter = chkLaunch.IsChecked == true;

                try
                {
                    await Task.Run(() =>
                    {
                        KillRunningThothProcesses(targetDir);
                        Directory.CreateDirectory(targetDir);
                        using (var archive = ZipFile.OpenRead(payloadZip))
                        {
                            int total = Math.Max(1, archive.Entries.Count);
                            int done = 0;
                            foreach (var entry in archive.Entries)
                            {
                                string destPath = System.IO.Path.GetFullPath(System.IO.Path.Combine(targetDir, entry.FullName));
                                if (!destPath.StartsWith(System.IO.Path.GetFullPath(targetDir), StringComparison.OrdinalIgnoreCase))
                                    continue;

                                if (string.IsNullOrEmpty(entry.Name))
                                {
                                    Directory.CreateDirectory(destPath);
                                }
                                else
                                {
                                    Directory.CreateDirectory(System.IO.Path.GetDirectoryName(destPath));
                                    ExtractEntryWithRetry(entry, destPath);
                                }

                                done++;
                                if (done % 15 == 0 || done == total)
                                {
                                    double pct = (done * 95.0) / total;
                                    win.Dispatcher.Invoke(() =>
                                    {
                                        progressBar.Value = pct;
                                        statusText.Text = string.Format("Inscribing sacred archives... {0:0}% ({1}/{2})", pct, done, total);
                                        int lit = (int)(pct / 10.0);
                                        for (int i = 0; i < 10; i++)
                                            romanBlocks[i].Foreground = HexBrush(i < lit ? "#F5D061" : "#4A4638");
                                    });
                                }
                            }
                        }

                        // Copy self as Uninstall.exe
                        string selfExe = Assembly.GetExecutingAssembly().Location;
                        string uninstallerExe = System.IO.Path.Combine(targetDir, "Uninstall.exe");
                        File.Copy(selfExe, uninstallerExe, true);

                        // Registry entries (preserve License & Secrets)
                        using (var thothKey = Registry.CurrentUser.CreateSubKey(@"Software\ThothIDE"))
                        {
                            if (thothKey != null) thothKey.SetValue("InstallDir", targetDir);
                        }
                        string appExePath = System.IO.Path.Combine(targetDir, AppExeName);
                        using (var uninstKey = Registry.CurrentUser.CreateSubKey(UninstallRegKey))
                        {
                            if (uninstKey != null)
                            {
                                uninstKey.SetValue("DisplayName", ProductName);
                                uninstKey.SetValue("DisplayVersion", ProductVersion);
                                uninstKey.SetValue("Publisher", Publisher);
                                uninstKey.SetValue("URLInfoAbout", Website);
                                uninstKey.SetValue("InstallLocation", targetDir);
                                uninstKey.SetValue("DisplayIcon", appExePath);
                                uninstKey.SetValue("UninstallString", "\"" + uninstallerExe + "\" /uninstall");
                                uninstKey.SetValue("NoModify", 1, RegistryValueKind.DWord);
                                uninstKey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                            }
                        }

                        if (createDesktop)
                        {
                            string desktopLnk = System.IO.Path.Combine(
                                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                                ProductName + ".lnk");
                            CreateShortcut(desktopLnk, appExePath, targetDir, appExePath);
                        }

                        if (createStart)
                        {
                            string smDir = System.IO.Path.Combine(
                                Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                                ProductName);
                            Directory.CreateDirectory(smDir);
                            CreateShortcut(System.IO.Path.Combine(smDir, ProductName + ".lnk"), appExePath, targetDir, appExePath);
                            CreateShortcut(System.IO.Path.Combine(smDir, "Uninstall " + ProductName + ".lnk"), uninstallerExe, targetDir, appExePath, "/uninstall");
                        }

                        if (pinTaskbar)
                        {
                            RunHiddenPowerShell(
                                "$s = New-Object -ComObject Shell.Application; " +
                                "$f = $s.Namespace('" + targetDir.Replace("'", "''") + "'); " +
                                "$i = $f.ParseName('" + AppExeName + "'); " +
                                "$v = $i.Verbs() | Where-Object { $_.Name -replace '&','' -match 'Pin to taskbar' }; " +
                                "if ($v) { $v.DoIt() }");
                        }
                    });

                    progressBar.Value = 100;
                    for (int i = 0; i < 10; i++) romanBlocks[i].Foreground = HexBrush("#F5D061");
                    statusText.Text = "Installation complete!";
                    statusText.Foreground = HexBrush("#2DD4BF");

                    if (launchAfter)
                    {
                        string exe = System.IO.Path.Combine(targetDir, AppExeName);
                        if (File.Exists(exe))
                        {
                            Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = targetDir, UseShellExecute = true });
                        }
                    }
                    win.Close();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(win, "Installation failed: " + ex.Message, ProductName, MessageBoxButton.OK, MessageBoxImage.Error);
                    installBtn.IsEnabled = true;
                    browseBtn.IsEnabled = true;
                    dirBox.IsEnabled = true;
                    cancelBtn.IsEnabled = true;
                }
            };

            if (isAutoUpdate)
            {
                win.Loaded += (s, e) => installBtn.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            }

            return win;
        }

        private static Window CreateUninstallWindow()
        {
            string installDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            var win = new Window
            {
                Title = "Uninstall Thoth IDE",
                Width = 460,
                Height = 220,
                WindowStartupLocation = WindowStartupLocation.CenterScreen,
                WindowStyle = WindowStyle.None,
                Background = HexBrush("#0B0D14"),
                BorderBrush = HexBrush("#D4AF37"),
                BorderThickness = new Thickness(1.5),
                ResizeMode = ResizeMode.NoResize
            };

            var stack = new StackPanel { Margin = new Thickness(24) };
            stack.Children.Add(new TextBlock
            {
                Text = "UNINSTALL THOTH IDE",
                FontSize = 17,
                FontWeight = FontWeights.Bold,
                Foreground = HexBrush("#F5D061"),
                Margin = new Thickness(0, 0, 0, 10)
            });
            stack.Children.Add(new TextBlock
            {
                Text = "Remove Thoth IDE from:\n" + installDir + "\n\n(Your license & encrypted API keys in Registry are preserved.)",
                FontSize = 12,
                Foreground = HexBrush("#F4EBD0"),
                TextWrapping = TextWrapping.Wrap,
                Margin = new Thickness(0, 0, 0, 20)
            });

            var btnRow = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right };
            var cancel = MakeSecondaryButton("Cancel");
            cancel.Width = 90;
            cancel.Height = 32;
            cancel.Margin = new Thickness(0, 0, 10, 0);
            cancel.Click += (s, e) => win.Close();

            var remove = new Button
            {
                Content = "Uninstall",
                Width = 110,
                Height = 32,
                Background = HexBrush("#D4AF37"),
                Foreground = HexBrush("#0B0D14"),
                FontWeight = FontWeights.Bold,
                BorderThickness = new Thickness(0)
            };
            remove.Click += (s, e) =>
            {
                try
                {
                    KillRunningThothProcesses(installDir);
                    string desktopLnk = System.IO.Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                        ProductName + ".lnk");
                    if (File.Exists(desktopLnk)) File.Delete(desktopLnk);

                    string smDir = System.IO.Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                        ProductName);
                    if (Directory.Exists(smDir)) Directory.Delete(smDir, true);

                    Registry.CurrentUser.DeleteSubKeyTree(UninstallRegKey, false);
                    using (var k = Registry.CurrentUser.OpenSubKey(@"Software\ThothIDE", true))
                    {
                        if (k != null) k.DeleteValue("InstallDir", false);
                    }

                    // Self-cleanup directory after process exits
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c ping 127.0.0.1 -n 2 > nul & rd /s /q \"" + installDir + "\"",
                        WindowStyle = ProcessWindowStyle.Hidden,
                        CreateNoWindow = true,
                        UseShellExecute = false
                    });
                }
                catch { }
                win.Close();
            };

            btnRow.Children.Add(cancel);
            btnRow.Children.Add(remove);
            stack.Children.Add(btnRow);
            win.Content = stack;
            return win;
        }

        private static Button MakeSecondaryButton(string text)
        {
            return new Button
            {
                Content = text,
                Padding = new Thickness(12, 4, 12, 4),
                Background = HexBrush("#1A2133"),
                Foreground = HexBrush("#F4EBD0"),
                BorderBrush = HexBrush("#66D4AF37"),
                BorderThickness = new Thickness(1),
                FontSize = 12,
                Cursor = Cursors.Hand
            };
        }

        private static CheckBox MakeCheckBox(string text, bool isChecked)
        {
            return new CheckBox
            {
                Content = text,
                IsChecked = isChecked,
                Foreground = HexBrush("#F4EBD0"),
                FontSize = 12.5
            };
        }

        private static void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string iconPath, string args = "")
        {
            Type t = Type.GetTypeFromProgID("WScript.Shell");
            dynamic shell = Activator.CreateInstance(t);
            var lnk = shell.CreateShortcut(shortcutPath);
            lnk.TargetPath = targetPath;
            lnk.WorkingDirectory = workingDir;
            lnk.IconLocation = iconPath + ",0";
            if (!string.IsNullOrEmpty(args)) lnk.Arguments = args;
            lnk.Save();
            Marshal.FinalReleaseComObject(lnk);
            Marshal.FinalReleaseComObject(shell);
        }

        private static void KillRunningThothProcesses(string targetDir)
        {
            string fullTarget = System.IO.Path.GetFullPath(targetDir).TrimEnd('\\') + "\\";
            foreach (var proc in Process.GetProcessesByName("Thoth IDE"))
            {
                try
                {
                    string exePath = proc.MainModule != null ? proc.MainModule.FileName : "";
                    if (string.IsNullOrEmpty(exePath) || exePath.StartsWith(fullTarget, StringComparison.OrdinalIgnoreCase))
                    {
                        proc.Kill();
                        proc.WaitForExit(5000);
                    }
                }
                catch { }
            }
            System.Threading.Thread.Sleep(400);
        }

        private static void ExtractEntryWithRetry(ZipArchiveEntry entry, string destPath)
        {
            for (int attempt = 0; attempt < 4; attempt++)
            {
                try
                {
                    entry.ExtractToFile(destPath, true);
                    return;
                }
                catch (IOException)
                {
                    if (attempt >= 3) throw;
                    System.Threading.Thread.Sleep(350);
                }
            }
        }

        private static void RunHiddenPowerShell(string command)
        {
            try
            {
                var p = Process.Start(new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -WindowStyle Hidden -Command \"" + command.Replace("\"", "\\\"") + "\"",
                    WindowStyle = ProcessWindowStyle.Hidden,
                    CreateNoWindow = true,
                    UseShellExecute = false
                });
                if (p != null) p.WaitForExit(8000);
            }
            catch { }
        }
    }
}
