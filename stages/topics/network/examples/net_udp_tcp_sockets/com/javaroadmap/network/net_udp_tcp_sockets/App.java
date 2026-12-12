package com.javaroadmap.network.net_udp_tcp_sockets;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;

import static java.nio.charset.StandardCharsets.UTF_8;

/** 在本机回环上比较消息边界。所有等待都有上限，示例不依赖外部主机。 */
public final class App {
    private static final int TIMEOUT_MS = 3000;

    private App() {}

    public static void main(String[] args) throws Exception {
        InetAddress local = InetAddress.getByName("127.0.0.1");
        udpDatagram(local);
        tcpStream(local);
    }

    private static void udpDatagram(InetAddress local) throws Exception {
        try (var receiver = new DatagramSocket(0, local);
             var sender = new DatagramSocket(0, local)) {
            receiver.setSoTimeout(TIMEOUT_MS);
            byte[] payload = "udp-ping".getBytes(UTF_8);
            sender.send(new DatagramPacket(payload, payload.length, local, receiver.getLocalPort()));
            byte[] buffer = new byte[64];
            DatagramPacket incoming = new DatagramPacket(buffer, buffer.length);
            receiver.receive(incoming);
            String text = new String(incoming.getData(), incoming.getOffset(), incoming.getLength(), UTF_8);
            System.out.println("接收方收到数据报：" + text + " | 字节数=" + incoming.getLength());
        }
    }

    private static void tcpStream(InetAddress local) throws Exception {
        try (var server = new ServerSocket(0, 1, local);
             var client = new Socket()) {
            server.setSoTimeout(TIMEOUT_MS);
            client.connect(new InetSocketAddress(local, server.getLocalPort()), TIMEOUT_MS);
            try (var accepted = server.accept()) {
                accepted.setSoTimeout(TIMEOUT_MS);
                // 连接建立后，应用通过换行划分消息。两次 write 不等于两次 read。
                var out = client.getOutputStream();
                out.write("tcp-".getBytes(UTF_8));
                out.write("ping\nsecond\n".getBytes(UTF_8));
                out.flush();
                client.shutdownOutput(); // 对端读完最后一行可观察到 EOF
                var input = new BufferedReader(new InputStreamReader(accepted.getInputStream(), UTF_8));
                String line;
                while ((line = input.readLine()) != null) {
                    System.out.println("服务端按字节流读到：" + line);
                }
            }
        }
    }
}
